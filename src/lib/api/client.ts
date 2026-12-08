'use client';

// Use Next.js API route proxy for proper cookie handling
// Backend URL is configured via NEXT_PUBLIC_SOCKET_URL environment variable
const API_BASE_URL = '/api/proxy';

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  responseType?: 'json' | 'blob' | 'text';
}

// ============================================================
// Session Expiration Handling (Event-based)
//
// Uses browser CustomEvent for clean decoupling between API client
// and auth state management. Prevents burst of errors when session
// expires by detecting expiration once and failing subsequent
// requests fast without hitting the server.
// ============================================================
const SESSION_EXPIRED_EVENT = 'app:session-expired';
const SESSION_EXPIRED_CODES = ['SESSION_EXPIRED'];
let sessionExpired = false;

/**
 * Session expired event - dispatched once when session expiration is detected
 */
export function dispatchSessionExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  }
}

/**
 * Subscribe to session expired events
 * @returns Cleanup function to remove listener
 */
export function onSessionExpired(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  window.addEventListener(SESSION_EXPIRED_EVENT, handler);
  return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handler);
}

/**
 * Mark session as valid (call after successful login)
 */
export function markSessionValid(): void {
  sessionExpired = false;
}

/**
 * Custom error for session expiration
 */
export class SessionExpiredError extends Error {
  constructor() {
    super('Session expired');
    this.name = 'SessionExpiredError';
  }
}

// ============================================================
// Token Cache - Avoids JSON.parse on every API request
// ============================================================
const AUTH_STORAGE_KEY = 'auth-storage';
let cachedToken: string | null = null;
let cacheInitialized = false;

/**
 * Initialize token cache and listen for storage changes
 * Called once when module loads in browser
 */
function initTokenCache(): void {
  if (typeof window === 'undefined' || cacheInitialized) return;

  // Parse initial token
  cachedToken = parseTokenFromStorage();
  cacheInitialized = true;

  // Listen for storage changes (other tabs, logout, etc.)
  window.addEventListener('storage', (event) => {
    if (event.key === AUTH_STORAGE_KEY) {
      cachedToken = parseTokenFromStorage();
    }
  });
}

/**
 * Parse token from localStorage (called only when cache is invalid)
 */
function parseTokenFromStorage(): string | null {
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return parsed.state?.token || null;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

/**
 * Get cached token (fast path) or parse from storage (slow path)
 */
function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;

  // Initialize cache on first access
  if (!cacheInitialized) {
    initTokenCache();
  }

  return cachedToken;
}

/**
 * Invalidate token cache - call on login/logout
 * Exported for use by auth store
 */
export function invalidateTokenCache(): void {
  cachedToken = parseTokenFromStorage();
}

/**
 * Clear token cache - call on logout
 * Exported for use by auth store
 */
export function clearTokenCache(): void {
  cachedToken = null;
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { params, responseType = 'json', ...fetchOptions } = options;

    // Fast-fail if session is known to be expired (prevents burst of server requests)
    // Skip check for auth endpoints to allow login/logout to work
    const isAuthEndpoint = endpoint.startsWith('/auth/');
    if (sessionExpired && !isAuthEndpoint) {
      throw new SessionExpiredError();
    }

    let url = `${this.baseUrl}${endpoint}`;

    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.append(key, String(value));
        }
      });
      const queryString = searchParams.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    // Build headers with Authorization token if available
    const token = getStoredToken();
    const headers: HeadersInit = {
      ...options.headers,
    };

    // Only set Content-Type for non-blob, non-FormData requests.
    // FormData needs the browser to auto-set Content-Type with the multipart boundary.
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    if (responseType !== 'blob' && !isFormData) {
      (headers as Record<string, string>)['Content-Type'] = 'application/json';
    }

    if (token) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include', // Send cookies with requests for session auth
    });

    if (!response.ok) {
      // For blob requests, don't try to parse JSON error
      if (responseType === 'blob') {
        throw new Error(`HTTP ${response.status}`);
      }

      // Parse error response - backend returns { success: false, error: { code, message, details? } }
      const errorResponse = await response.json().catch(() => null);

      // Check for session expiration (401 with SESSION_EXPIRED code)
      if (response.status === 401 && !isAuthEndpoint) {
        const errorCode = errorResponse?.error?.code;
        if (SESSION_EXPIRED_CODES.includes(errorCode)) {
          // Mark session as expired and dispatch event (only once)
          if (!sessionExpired) {
            sessionExpired = true;
            dispatchSessionExpired();
          }
          throw new SessionExpiredError();
        }
      }

      // Extract error message from nested structure
      let errorMessage = `HTTP ${response.status}`;
      if (errorResponse?.error?.message) {
        errorMessage = errorResponse.error.message;
      } else if (errorResponse?.message) {
        errorMessage = errorResponse.message;
      }

      // Include field-level validation details if present
      if (errorResponse?.error?.details?.length > 0) {
        const details = errorResponse.error.details
          .map((d: { field: string; message: string }) => `${d.field}: ${d.message}`)
          .join(', ');
        errorMessage = `${errorMessage} (${details})`;
      }

      throw new Error(errorMessage);
    }

    if (response.status === 204) {
      return {} as T;
    }

    // Handle different response types
    if (responseType === 'blob') {
      return response.blob() as Promise<T>;
    } else if (responseType === 'text') {
      return response.text() as Promise<T>;
    }

    return response.json();
  }

  async get<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data ? (isFormData ? (data as BodyInit) : JSON.stringify(data)) : undefined,
    });
  }

  async put<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async patch<T>(endpoint: string, data?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async delete<T>(endpoint: string, options?: RequestOptions & { data?: unknown }): Promise<T> {
    const { data, ...restOptions } = options || {};
    return this.request<T>(endpoint, {
      ...restOptions,
      method: 'DELETE',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async upload<T>(endpoint: string, formData: FormData): Promise<T> {
    const token = getStoredToken();
    const headers: HeadersInit = {};

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers,
      body: formData,
      credentials: 'include', // Send cookies with requests for session auth
    });

    if (!response.ok) {
      const errorResponse = await response.json().catch(() => null);
      let errorMessage = `HTTP ${response.status}`;
      if (errorResponse?.error?.message) {
        errorMessage = errorResponse.error.message;
      } else if (errorResponse?.message) {
        errorMessage = errorResponse.message;
      }
      throw new Error(errorMessage);
    }

    return response.json();
  }

  /**
   * Download a blob via POST request (for bulk downloads)
   * Returns both the blob and filename from Content-Disposition header
   */
  async downloadBlob(endpoint: string, data?: unknown): Promise<{ blob: Blob; filename: string }> {
    const token = getStoredToken();
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers,
      body: data ? JSON.stringify(data) : undefined,
      credentials: 'include',
    });

    if (!response.ok) {
      const errorResponse = await response.json().catch(() => null);
      let errorMessage = `HTTP ${response.status}`;
      if (errorResponse?.error?.message) {
        errorMessage = errorResponse.error.message;
      } else if (errorResponse?.message) {
        errorMessage = errorResponse.message;
      }
      throw new Error(errorMessage);
    }

    // Extract filename from Content-Disposition. If a download endpoint
    // ever forgets to set this header, fall back to a safe placeholder
    // with a known extension — anything is better than the bare string
    // 'download' which causes browsers to invent a `.txt` extension and
    // save an empty file alongside the real one.
    let filename = 'download.bin';
    const contentDisposition = response.headers.get('content-disposition');
    if (contentDisposition) {
      const match = contentDisposition.match(/filename="(.+?)"/);
      if (match) {
        filename = match[1];
      }
    }

    const blob = await response.blob();
    return { blob, filename };
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
export default apiClient;
