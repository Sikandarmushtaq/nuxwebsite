'use client';

/**
 * Desktop login handoff page (RFC 8252 "OAuth 2.0 for Native Apps": loopback + PKCE).
 *
 * The native desktop app (Arix Call EXE) opens the system browser at:
 *   /desktop-login?redirect_uri=http://127.0.0.1:<port>/callback
 *                 &state=<rand>&code_challenge=<base64url>&code_challenge_method=S256
 *
 * The user authenticates here with the SAME login the web app uses (password /
 * Google / OTP — the password never leaves the browser). Once authenticated we
 * ask the backend for a one-time authorization `code` (POST /auth/desktop/authorize)
 * and 302 back to the EXE's loopback with `?code=...&state=...`. The EXE then
 * exchanges the code (+ its PKCE verifier) for a JWT at /auth/desktop/token.
 *
 * Only the opaque code is ever placed in the URL — never a token or password.
 *
 * This page is intentionally self-contained and does NOT modify /login.
 */

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import {
  FiArrowLeft,
  FiArrowRight,
  FiCheckCircle,
  FiEye,
  FiEyeOff,
  FiLock,
  FiMail,
  FiMonitor,
  FiShield,
  FiUser,
} from 'react-icons/fi';
import { Button, ErrorAlert, ThemeLogo } from '@/components/ui';
import { useAuthStore } from '@/lib/stores';
import { apiClient } from '@/lib/api/client';

type Phase = 'loading' | 'invalid' | 'login' | 'authorizing' | 'done' | 'error';

/**
 * Strict loopback validation (prevents token/code exfiltration to any other
 * origin). Only http on 127.0.0.1 / localhost with path exactly /callback.
 */
function isValidLoopbackRedirect(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.protocol !== 'http:') return false;
    if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') return false;
    if (u.pathname !== '/callback') return false;
    // Must be a clean callback — we append ?code=&state= ourselves.
    if (u.search !== '' || u.hash !== '') return false;
    return true;
  } catch {
    return false;
  }
}

// Soft brand gradient background — static (no motion) so the handoff feels
// instant. Mirrors the /login palette without pulling in its animated mesh.
function Backdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-br from-slate-50 via-white to-slate-100 dark:from-slate-950 dark:via-slate-950 dark:to-black"
    >
      <div className="absolute -top-40 -left-40 h-[38rem] w-[38rem] rounded-full bg-[radial-gradient(circle,_rgba(59,130,246,0.25),_rgba(59,130,246,0)_70%)] blur-3xl" />
      <div className="absolute -bottom-40 right-0 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,_rgba(139,92,246,0.22),_rgba(139,92,246,0)_70%)] blur-3xl" />
    </div>
  );
}

function CardShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-16 sm:px-6">
      <Backdrop />
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center gap-3">
          <ThemeLogo alt="Nuxcall" className="h-11 w-11" />
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/70 px-3 py-1 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <FiMonitor size={12} /> Desktop sign-in · Arix Call
          </span>
        </div>
        <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white/85 p-7 shadow-2xl shadow-blue-500/15 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/70 sm:p-9">
          {children}
        </div>
      </div>
    </main>
  );
}

function DesktopLoginInner() {
  const params = useSearchParams();
  const redirectUri = params.get('redirect_uri') ?? '';
  const state = params.get('state') ?? '';
  const codeChallenge = params.get('code_challenge') ?? '';
  const codeChallengeMethod = params.get('code_challenge_method') ?? '';

  const {
    login,
    loginWithGoogle,
    isAuthenticated,
    isLoading,
    error,
    user,
    clearError,
    _hasHydrated,
    otpStep,
    otpEmail,
    otpCooldown,
    otpMessage,
    otpRemainingAttempts,
    checkOtpRequired,
    sendOtp,
    verifyOtp,
    resetOtpState,
  } = useAuthStore();

  const isGoogleSsoEnabled = !!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  const [phase, setPhase] = useState<Phase>('loading');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [googleNonce, setGoogleNonce] = useState<string | null>(null);
  const handoffStarted = useRef(false);

  const paramsValid =
    isValidLoopbackRedirect(redirectUri) &&
    !!state &&
    !!codeChallenge &&
    codeChallengeMethod === 'S256';

  // Clean up OTP state when leaving the page.
  useEffect(() => () => resetOtpState(), [resetOtpState]);

  // Fetch a Google CSRF nonce (only if SSO is configured).
  useEffect(() => {
    if (!isGoogleSsoEnabled) return;
    (async () => {
      try {
        const res = await apiClient.get<{ success: boolean; data: { nonce: string } }>(
          '/auth/google/nonce'
        );
        if (res.success) setGoogleNonce(res.data.nonce);
      } catch {
        /* non-fatal */
      }
    })();
  }, [isGoogleSsoEnabled]);

  // Decide the initial phase once hydrated: invalid params, or login vs handoff.
  useEffect(() => {
    if (!_hasHydrated) return;
    if (!paramsValid) {
      setPhase('invalid');
      return;
    }
    setPhase((prev) =>
      prev === 'loading' ? (isAuthenticated && user ? 'authorizing' : 'login') : prev
    );
  }, [_hasHydrated, paramsValid, isAuthenticated, user]);

  // Once authenticated (and params valid), move into the handoff.
  useEffect(() => {
    if (!paramsValid) return;
    if (isAuthenticated && user && (phase === 'login' || phase === 'loading')) {
      setPhase('authorizing');
    }
  }, [isAuthenticated, user, paramsValid, phase]);

  // The handoff: mint a one-time code, then redirect to the EXE's loopback.
  useEffect(() => {
    if (phase !== 'authorizing' || handoffStarted.current) return;
    handoffStarted.current = true;
    (async () => {
      try {
        const res = await apiClient.post<{ success: boolean; data: { code: string } }>(
          '/auth/desktop/authorize',
          { code_challenge: codeChallenge, code_challenge_method: 'S256' }
        );
        if (!res.success || !res.data?.code) throw new Error('authorize failed');
        const target = `${redirectUri}?code=${encodeURIComponent(res.data.code)}&state=${encodeURIComponent(
          state
        )}`;
        setPhase('done');
        // Hand the code back to the EXE's local listener.
        window.location.replace(target);
      } catch {
        handoffStarted.current = false;
        setPhase('error');
      }
    })();
  }, [phase, codeChallenge, redirectUri, state]);

  const handleCredentialsSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      clearError();
      try {
        const requiresOtp = await checkOtpRequired(username, password);
        if (requiresOtp) {
          await sendOtp();
        } else {
          await login({ username, password });
        }
      } catch {
        /* error surfaced via store */
      }
    },
    [clearError, checkOtpRequired, username, password, sendOtp, login]
  );

  const handleOtpSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      clearError();
      try {
        await verifyOtp(otp);
      } catch {
        /* error surfaced via store */
      }
    },
    [clearError, verifyOtp, otp]
  );

  const handleGoogleSuccess = useCallback(
    async (cred: CredentialResponse) => {
      clearError();
      if (!cred.credential) return;
      try {
        await loginWithGoogle(cred.credential, googleNonce || undefined);
      } catch {
        /* error surfaced via store */
      }
    },
    [clearError, loginWithGoogle, googleNonce]
  );

  // ── Terminal / transitional screens ───────────────────────────────────────
  if (phase === 'loading') {
    return (
      <CardShell>
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--primary-600)] border-t-transparent" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Preparing secure sign-in…</p>
        </div>
      </CardShell>
    );
  }

  if (phase === 'invalid') {
    return (
      <CardShell>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400">
            <FiShield size={22} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Invalid sign-in link</h1>
          <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
            This desktop sign-in request is missing or has an invalid callback. Please start the
            sign-in again from the Arix Call app.
          </p>
          <Link
            href="/"
            className="mt-2 text-sm font-semibold text-[var(--primary-600)] transition hover:underline"
          >
            Go to Nuxcall
          </Link>
        </div>
      </CardShell>
    );
  }

  if (phase === 'authorizing' || phase === 'done') {
    return (
      <CardShell>
        <div className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--primary-600)] border-t-transparent" />
          <p className="text-sm text-slate-600 dark:text-slate-300">Signing you in to Arix Call…</p>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            You can return to the app — this tab will hand off automatically.
          </p>
        </div>
      </CardShell>
    );
  }

  if (phase === 'error') {
    return (
      <CardShell>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <FiShield size={22} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Sign-in couldn&rsquo;t complete
          </h1>
          <p className="max-w-xs text-sm text-slate-500 dark:text-slate-400">
            Something went wrong handing off to the app. Please close this tab and try signing in
            again from Arix Call.
          </p>
          <button
            type="button"
            onClick={() => {
              handoffStarted.current = false;
              setPhase(isAuthenticated && user ? 'authorizing' : 'login');
            }}
            className="mt-2 text-sm font-semibold text-[var(--primary-600)] transition hover:underline"
          >
            Try again
          </button>
        </div>
      </CardShell>
    );
  }

  // ── OTP step ──────────────────────────────────────────────────────────────
  if (otpStep === 'otp') {
    return (
      <CardShell>
        <div className="mb-6 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] text-white shadow-lg shadow-blue-500/30">
            <FiShield size={20} />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
            Verify it&rsquo;s you
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            We sent a 6-digit code to{' '}
            <span className="font-semibold text-[var(--primary-600)]">{otpEmail}</span>
          </p>
        </div>

        {otpMessage && !error && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <FiMail className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
            <p className="text-sm text-emerald-700 dark:text-emerald-300">{otpMessage}</p>
          </div>
        )}
        {error && <ErrorAlert message={error} className="mb-5" />}

        <form onSubmit={handleOtpSubmit} className="space-y-5">
          <input
            type="text"
            inputMode="numeric"
            placeholder="000000"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            autoFocus
            maxLength={6}
            className="w-full rounded-xl border border-slate-200/80 bg-white/80 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] text-slate-900 outline-none transition placeholder:text-base placeholder:tracking-normal placeholder:text-slate-400 focus:border-[var(--primary-600)] focus:ring-2 focus:ring-[var(--primary-600)]/25 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
          />
          {otpRemainingAttempts !== null && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              {otpRemainingAttempts} attempts remaining
            </p>
          )}
          <Button
            type="submit"
            className="h-12 w-full rounded-full bg-[var(--primary-600)] text-sm font-bold text-white shadow-lg shadow-blue-500/30 transition hover:scale-[1.02] hover:bg-[var(--primary-700)]"
            loading={isLoading}
            disabled={otp.length !== 6}
          >
            <span className="flex items-center justify-center gap-2">
              Verify <FiArrowRight size={14} />
            </span>
          </Button>
          <div className="text-center text-sm">
            {otpCooldown > 0 ? (
              <span className="text-slate-500 dark:text-slate-400">
                Resend in{' '}
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {otpCooldown}s
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  clearError();
                  sendOtp();
                }}
                disabled={isLoading}
                className="font-semibold text-[var(--primary-600)] transition hover:underline disabled:opacity-50"
              >
                Resend code
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              resetOtpState();
              setOtp('');
            }}
            className="flex w-full items-center justify-center gap-1.5 py-1 text-sm font-medium text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <FiArrowLeft size={14} /> Back to sign in
          </button>
        </form>
      </CardShell>
    );
  }

  // ── Credentials step ──────────────────────────────────────────────────────
  return (
    <CardShell>
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Sign in to{' '}
          <span className="bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent">
            Arix Call
          </span>
        </h1>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
          <FiCheckCircle size={13} className="text-emerald-500" />
          Your password stays in this browser
        </p>
      </div>

      {error && <ErrorAlert message={error} className="mb-5" />}

      <form onSubmit={handleCredentialsSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
          >
            Email
          </label>
          <div className="relative">
            <FiUser
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="email"
              autoFocus
              className="w-full rounded-xl border border-slate-200/80 bg-white/80 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[var(--primary-600)] focus:ring-2 focus:ring-[var(--primary-600)]/25 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
          >
            Password
          </label>
          <div className="relative">
            <FiLock
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full rounded-xl border border-slate-200/80 bg-white/80 py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[var(--primary-600)] focus:ring-2 focus:ring-[var(--primary-600)]/25 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
            >
              {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-[var(--primary-600)] transition hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          className="group h-12 w-full rounded-full bg-[var(--primary-600)] text-sm font-bold text-white shadow-lg shadow-blue-500/30 transition hover:scale-[1.02] hover:bg-[var(--primary-700)]"
          loading={isLoading}
          disabled={!username || !password}
        >
          <span className="flex items-center justify-center gap-2">
            {isLoading ? 'Signing in…' : 'Sign in'}
            {!isLoading && (
              <FiArrowRight
                size={14}
                className="transition-transform group-hover:translate-x-0.5"
              />
            )}
          </span>
        </Button>
      </form>

      {isGoogleSsoEnabled && (
        <>
          <div className="my-6 flex items-center gap-4">
            <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              or continue with
            </span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
          </div>
          <div className="flex justify-center">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => {}}
              theme="outline"
              size="large"
              width="100%"
              text="continue_with"
              shape="rectangular"
            />
          </div>
        </>
      )}

      <p className="mt-7 text-center text-[11px] text-slate-500 dark:text-slate-400">
        Signing in here connects the Arix Call desktop app to your account.
      </p>
    </CardShell>
  );
}

export default function DesktopLoginPage() {
  return (
    <Suspense
      fallback={
        <CardShell>
          <div className="flex justify-center py-8">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--primary-600)] border-t-transparent" />
          </div>
        </CardShell>
      }
    >
      <DesktopLoginInner />
    </Suspense>
  );
}
