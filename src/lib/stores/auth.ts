'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  apiClient,
  invalidateTokenCache,
  clearTokenCache,
  onSessionExpired,
  markSessionValid,
} from '@/lib/api/client';
import { authApiService } from '@/lib/api/services/auth.service';
import { clearQueryCache, invalidateAllQueries } from '@/lib/providers/QueryProvider';
// Engine router (SIP.js or LiveKit, whichever is active) — see lib/call/call-engine.
import { callEngine as sipManager } from '@/lib/call/call-engine';
import type {
  User,
  LoginCredentials,
  ApiResponse,
  LoginData,
  AuthState,
  OtpVerifyRequest,
} from '@/lib/types';

/**
 * Token refresh constants
 */
const TOKEN_REFRESH_THRESHOLD_MS = 5 * 60 * 1000; // Refresh 5 minutes before expiry
const TOKEN_CHECK_INTERVAL_MS = 60 * 1000; // Check every minute

interface RefreshTokenResponse {
  token: string;
  expiresAt: string;
}

// ============================================================
// OTP State (for admin 2FA authentication flow)
// Note: OTP state is kept in auth store because it leads to
// authenticated state - separating would add unnecessary complexity
//
// SECURITY NOTE: Password is temporarily stored in memory during OTP flow.
// - NOT persisted to localStorage (excluded from partialize)
// - Cleared immediately after successful OTP verification
// - Only exists for the duration of the OTP verification process
//
// FUTURE IMPROVEMENT: Backend should issue a temporary OTP session token
// after initial credential check, eliminating need to retain password.
// See FUTUREFIX.md for details.
// ============================================================

/**
 * OTP login step
 */
type OtpStep = 'credentials' | 'otp' | 'complete';

/**
 * OTP state for admin 2FA flow
 */
interface OtpState {
  otpStep: OtpStep;
  otpEmail: string | null;
  otpPassword: string | null;
  otpCooldown: number;
  otpExpiresIn: number;
  otpRemainingAttempts: number | null;
  otpMessage: string | null;
}

interface AuthStore extends AuthState, OtpState {
  // Hydration state - tracks if zustand has loaded from localStorage
  _hasHydrated: boolean;
  setHasHydrated: (state: boolean) => void;
  // Auth methods
  login: (credentials: LoginCredentials) => Promise<void>;
  loginWithGoogle: (idToken: string, nonce?: string) => Promise<void>;
  logout: () => void;
  setUser: (user: User) => void;
  setLoading: (loading: boolean) => void;
  clearError: () => void;
  checkAuth: () => Promise<void>;
  refreshToken: () => Promise<boolean>;
  startTokenRefreshTimer: () => void;
  stopTokenRefreshTimer: () => void;
  // Phone number methods
  switchActivePhone: (phoneNumber: string) => Promise<void>;
  // OTP methods
  checkOtpRequired: (email: string, password: string) => Promise<boolean>;
  sendOtp: () => Promise<boolean>;
  verifyOtp: (otp: string) => Promise<void>;
  resetOtpState: () => void;
  setOtpCooldown: (seconds: number) => void;
}

// Use ReturnType for browser compatibility (NodeJS.Timeout is not available in browser)
let refreshTimerId: ReturnType<typeof setInterval> | null = null;
let otpCooldownTimerId: ReturnType<typeof setInterval> | null = null;

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      // Hydration state
      _hasHydrated: false,
      setHasHydrated: (state: boolean) => set({ _hasHydrated: state }),
      // Auth state
      user: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      expiresAt: null,
      token: null,
      // OTP state
      otpStep: 'credentials' as OtpStep,
      otpEmail: null,
      otpPassword: null,
      otpCooldown: 0,
      otpExpiresIn: 0,
      otpRemainingAttempts: null,
      otpMessage: null,

      login: async (credentials: LoginCredentials) => {
        set({ isLoading: true, error: null });
        try {
          const response = await apiClient.post<ApiResponse<LoginData>>('/auth/login', {
            username: credentials.username,
            password: credentials.password,
            rememberMe: true,
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
          });

          const loginData = response.data;

          set({
            user: loginData.user,
            expiresAt: loginData.expiresAt,
            token: loginData.token || null,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });

          // Mark session as valid (clears session expired flag)
          markSessionValid();

          // Update token cache for API client
          invalidateTokenCache();

          // Invalidate all queries to force fresh data fetch after login
          invalidateAllQueries();

          // Start token refresh timer
          get().startTokenRefreshTimer();
        } catch (error) {
          set({
            isLoading: false,
            error: error instanceof Error ? error.message : 'Login failed',
          });
          throw error;
        }
      },

      loginWithGoogle: async (idToken: string, nonce?: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await apiClient.post<ApiResponse<LoginData>>('/auth/google', {
            idToken,
            nonce,
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
          });

          const loginData = response.data;

          set({
            user: loginData.user,
            expiresAt: loginData.expiresAt,
            token: loginData.token || null,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });

          // Mark session as valid (clears session expired flag)
          markSessionValid();

          // Update token cache for API client
          invalidateTokenCache();

          // Invalidate all queries to force fresh data fetch after login
          invalidateAllQueries();

          // Start token refresh timer
          get().startTokenRefreshTimer();
        } catch (error) {
          set({
            isLoading: false,
            error: error instanceof Error ? error.message : 'Google login failed',
          });
          throw error;
        }
      },

      logout: () => {
        // Synchronously suppress any SIP auto-reconnect/re-register BEFORE we
        // tear anything down. Otherwise the transport-close handler (or failover
        // / keepalive) re-registers the extension milliseconds after logout, and
        // incoming calls keep ringing even on the landing page. Setting the
        // intent first guarantees the async disconnect below can't be raced by a
        // reconnect.
        sipManager.markIntentDisconnected();

        // Stop refresh timer first
        get().stopTokenRefreshTimer();

        // Disconnect SIP to prevent stale credentials on next login
        // This is critical - otherwise the next user will have the old user's display name
        sipManager.disconnect().catch(() => {
          // Ignore disconnect errors - we're logging out anyway
        });

        // Clear token cache for API client
        clearTokenCache();

        // Clear all React Query cache to prevent stale data on next login
        clearQueryCache();

        // Clear state immediately (synchronous - no waiting for API)
        set({
          user: null,
          isAuthenticated: false,
          error: null,
          expiresAt: null,
          token: null,
        });

        // Clear localStorage explicitly to ensure clean logout
        if (typeof window !== 'undefined') {
          localStorage.removeItem('auth-storage');
        }

        // Call logout API in background (don't wait for it)
        apiClient.post('/auth/logout', {}).catch(() => {
          // Ignore logout errors - we've already cleared local state
        });
      },

      setUser: (user: User) => {
        set({ user });
      },

      switchActivePhone: async (phoneNumber: string) => {
        try {
          const response = await apiClient.post<ApiResponse<User>>('/auth/active-phone', {
            phoneNumber,
          });
          if (response.success && response.data) {
            set({ user: response.data });
            // No invalidateAllQueries() — pages show data for ALL numbers.
            // Only the active phone (caller ID / SMS sender) changes.
            // SipProvider detects senderPhone change and re-registers SIP.
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Failed to switch phone number';
          set({ error: message });
          throw error;
        }
      },

      setLoading: (loading: boolean) => {
        set({ isLoading: loading });
      },

      clearError: () => {
        set({ error: null });
      },

      checkAuth: async () => {
        try {
          set({ isLoading: true });
          const response = await apiClient.get<ApiResponse<User>>('/auth/me');
          if (response.success) {
            // Mark session as valid (clears session expired flag)
            markSessionValid();
            set({
              user: response.data,
              isAuthenticated: true,
              isLoading: false,
            });
            // Start refresh timer if authenticated
            get().startTokenRefreshTimer();
          } else {
            set({
              user: null,
              isAuthenticated: false,
              isLoading: false,
            });
          }
        } catch {
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
          });
        }
      },

      refreshToken: async () => {
        const { token, expiresAt } = get();

        // Only refresh if we have a token
        if (!token) {
          return false;
        }

        // Check if token needs refresh (expires within threshold)
        if (expiresAt) {
          const expiryTime = new Date(expiresAt).getTime();
          const now = Date.now();
          const timeUntilExpiry = expiryTime - now;

          // Don't refresh if more than 5 minutes remaining
          if (timeUntilExpiry > TOKEN_REFRESH_THRESHOLD_MS) {
            return true;
          }
        }

        try {
          const response = await apiClient.post<ApiResponse<RefreshTokenResponse>>(
            '/auth/refresh-token',
            {}
          );

          if (response.success) {
            set({
              token: response.data.token,
              expiresAt: response.data.expiresAt,
            });
            return true;
          }
        } catch (error) {
          console.error('Token refresh failed:', error);
          // If refresh fails, logout the user
          get().logout();
        }

        return false;
      },

      startTokenRefreshTimer: () => {
        // Clear existing timer
        if (refreshTimerId) {
          clearInterval(refreshTimerId);
        }

        // Check token expiry periodically
        refreshTimerId = setInterval(() => {
          const { isAuthenticated, expiresAt } = get();

          if (!isAuthenticated || !expiresAt) {
            return;
          }

          const expiryTime = new Date(expiresAt).getTime();
          const now = Date.now();
          const timeUntilExpiry = expiryTime - now;

          // Refresh if expiring within threshold
          if (timeUntilExpiry <= TOKEN_REFRESH_THRESHOLD_MS && timeUntilExpiry > 0) {
            get().refreshToken();
          }

          // If already expired, logout
          if (timeUntilExpiry <= 0) {
            console.warn('Token expired, logging out');
            get().logout();
          }
        }, TOKEN_CHECK_INTERVAL_MS);
      },

      stopTokenRefreshTimer: () => {
        if (refreshTimerId) {
          clearInterval(refreshTimerId);
          refreshTimerId = null;
        }
      },

      // OTP Methods
      checkOtpRequired: async (email: string, password: string) => {
        set({ isLoading: true, error: null });
        try {
          const response = await authApiService.checkOtpRequired(email);

          if (response.requiresOtp) {
            // Store credentials for OTP flow
            set({
              otpStep: 'otp',
              otpEmail: email,
              otpPassword: password,
              otpMessage: response.message || 'OTP verification required',
              isLoading: false,
            });
            return true;
          }

          set({ isLoading: false });
          return false;
        } catch (error) {
          set({
            isLoading: false,
            error: error instanceof Error ? error.message : 'Failed to check OTP requirement',
          });
          return false;
        }
      },

      sendOtp: async () => {
        const { otpEmail } = get();
        if (!otpEmail) {
          set({ error: 'No email address for OTP' });
          return false;
        }

        set({ isLoading: true, error: null });
        try {
          const response = await authApiService.sendOtp(otpEmail);

          if (response.success) {
            set({
              otpMessage: response.message,
              otpRemainingAttempts: response.remainingAttempts ?? null,
              otpExpiresIn: response.expiresIn ?? 0,
              isLoading: false,
            });

            // Start cooldown if present
            if (response.cooldownRemaining) {
              get().setOtpCooldown(response.cooldownRemaining);
            }

            return true;
          } else {
            set({
              error: response.message,
              isLoading: false,
            });

            // Handle cooldown error
            if (response.cooldownRemaining) {
              get().setOtpCooldown(response.cooldownRemaining);
            }

            return false;
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to send OTP';
          set({
            isLoading: false,
            error: errorMessage,
          });
          return false;
        }
      },

      verifyOtp: async (otp: string) => {
        const { otpEmail, otpPassword } = get();
        if (!otpEmail || !otpPassword) {
          set({ error: 'Missing credentials for OTP verification' });
          throw new Error('Missing credentials');
        }

        set({ isLoading: true, error: null });
        try {
          const response = await authApiService.verifyOtp({
            email: otpEmail,
            otp,
            password: otpPassword,
          });

          if (response.success && response.user) {
            set({
              user: response.user,
              token: response.token || null,
              expiresAt: response.expiresAt || null,
              isAuthenticated: true,
              isLoading: false,
              error: null,
              otpStep: 'complete',
              otpEmail: null,
              otpPassword: null,
              otpCooldown: 0,
              otpExpiresIn: 0,
              otpMessage: null,
            });

            // Mark session as valid (clears session expired flag)
            markSessionValid();

            // Update token cache for API client
            invalidateTokenCache();

            // Invalidate all queries to force fresh data fetch after login
            invalidateAllQueries();

            // Start token refresh timer
            get().startTokenRefreshTimer();
          } else {
            set({
              isLoading: false,
              error: response.message || 'OTP verification failed',
            });
            throw new Error(response.message || 'OTP verification failed');
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'OTP verification failed';
          set({
            isLoading: false,
            error: errorMessage,
          });
          throw error;
        }
      },

      resetOtpState: () => {
        // Clear cooldown timer
        if (otpCooldownTimerId) {
          clearInterval(otpCooldownTimerId);
          otpCooldownTimerId = null;
        }

        set({
          otpStep: 'credentials',
          otpEmail: null,
          otpPassword: null,
          otpCooldown: 0,
          otpExpiresIn: 0,
          otpRemainingAttempts: null,
          otpMessage: null,
          error: null,
        });
      },

      setOtpCooldown: (seconds: number) => {
        set({ otpCooldown: seconds });

        // Clear existing timer
        if (otpCooldownTimerId) {
          clearInterval(otpCooldownTimerId);
        }

        // Start countdown
        otpCooldownTimerId = setInterval(() => {
          const { otpCooldown } = get();
          if (otpCooldown <= 1) {
            if (otpCooldownTimerId) {
              clearInterval(otpCooldownTimerId);
              otpCooldownTimerId = null;
            }
            set({ otpCooldown: 0 });
          } else {
            set({ otpCooldown: otpCooldown - 1 });
          }
        }, 1000);
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        expiresAt: state.expiresAt,
        token: state.token,
      }),
      onRehydrateStorage: () => (state) => {
        // Mark hydration as complete
        state?.setHasHydrated(true);

        // Listen for session expiration events from API client
        onSessionExpired(() => {
          // Clear state without making API call (session already expired)
          state?.stopTokenRefreshTimer();
          clearTokenCache();
          clearQueryCache();
          useAuthStore.setState({
            user: null,
            isAuthenticated: false,
            error: null,
            expiresAt: null,
            token: null,
          });
        });

        // Start refresh timer when store is rehydrated (page reload)
        if (state?.isAuthenticated && state?.token) {
          markSessionValid();
          state.startTokenRefreshTimer();
        }
      },
    }
  )
);
