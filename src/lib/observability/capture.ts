/**
 * Local no-op stand-in for the Sentry SDK.
 *
 * Sentry runs with NO DSN in production (it reports nothing), yet importing
 * `@sentry/nextjs` in app code pulled its OpenTelemetry `require-in-the-middle`
 * dependency into the server bundle — which breaks the Next 16 **Turbopack**
 * build (dynamic SSR routes 500 with "Failed to load external module
 * require-in-the-middle-<hash>"). Routing the error boundaries through this shim
 * removes that import, so the app can build with Turbopack (~2–3 min) instead of
 * the Webpack pin (~15–20 min) — with no behavioural change, since Sentry was
 * inert anyway.
 *
 * To re-enable real error reporting later, wire a provider in here (and set a
 * DSN). The call sites (error boundaries) don't need to change.
 */

export interface CaptureScope {
  setTag: (key: string, value: unknown) => void;
  setExtra: (key: string, value: unknown) => void;
}

const noopScope: CaptureScope = {
  setTag: () => {},
  setExtra: () => {},
};

/** Report an error. No-op in prod (matches the DSN-less Sentry); logs in dev.
 *  Returns an event id string to preserve the old `Sentry.captureException` shape. */
export function captureException(error: unknown, _context?: unknown): string {
  if (process.env.NODE_ENV !== 'production') {
    console.error('[error-boundary]', error);
  }
  return '';
}

/** Run a callback with a (no-op) scope — mirrors `Sentry.withScope`. */
export function withScope(callback: (scope: CaptureScope) => void): void {
  callback(noopScope);
}

/** No-op — there is no Sentry backend to open a user report dialog against. */
export function showReportDialog(_options?: { eventId?: string }): void {}
