'use client';

import React, { useEffect, useState } from 'react';
import { FiLock, FiEye, FiEyeOff, FiCheck, FiX, FiLogOut } from 'react-icons/fi';
import { Button, Input } from '@/components/ui';
import { toast } from '@/lib/stores/toast';
import { useAuthStore } from '@/lib/stores/auth';
import { authApiService } from '@/lib/api/services/auth.service';

/**
 * ForcePasswordChange
 *
 * Non-dismissible, full-screen gate shown whenever the signed-in user still has
 * `mustChangePassword` set — i.e. they are still on the system-generated / admin-set
 * password (new accounts, and all pre-existing accounts after the one-time backfill).
 * It overlays the whole app until they replace it with a password only they know,
 * then clears the flag in the auth store so the app unblocks without a reload.
 *
 * Mounted once inside each authenticated shell (/phone, /admin, /org) so it covers
 * every role. Renders nothing when the flag is clear.
 */
// Matches the backend passwordSchema (validation.middleware.ts): min 8 characters,
// no composition rules (length over complexity, by product decision).
const MIN_LEN = 8;

export function ForcePasswordChange() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsChange = !!user?.mustChangePassword;

  // Lock background scroll while the gate is up so it can't be scrolled behind.
  useEffect(() => {
    if (!needsChange) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [needsChange]);

  // Kept as a direct check (not `needsChange`) so TS narrows `user` to non-null below.
  if (!user?.mustChangePassword) return null;

  const lengthOk = next.length >= MIN_LEN;
  const canSubmit = current.length > 0 && lengthOk && confirm === next && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!lengthOk) {
      setError(`New password must be at least ${MIN_LEN} characters.`);
      return;
    }
    if (next !== confirm) {
      setError('New passwords do not match.');
      return;
    }
    if (next === current) {
      setError('New password must be different from your current password.');
      return;
    }
    setSubmitting(true);
    try {
      await authApiService.changePassword(current, next);
      // Clear the flag locally so the gate closes immediately (server already
      // cleared must_change_password in the same request).
      setUser({ ...user, mustChangePassword: false });
      toast.success('Password updated — you’re all set.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update password. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-pw-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-2xl">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-100)] dark:bg-[var(--primary-900)]/40">
            <FiLock className="h-5 w-5 text-[var(--primary-600)]" />
          </div>
          <div>
            <h2 id="force-pw-title" className="text-lg font-bold text-[var(--foreground)]">
              Create your password
            </h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              For your security, replace the temporary password with one only you know.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="fpc-current"
              className="mb-1 block text-sm font-medium text-[var(--foreground)]"
            >
              Current password
            </label>
            <Input
              id="fpc-current"
              type={show ? 'text' : 'password'}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              placeholder="The password you just signed in with"
              autoFocus
              required
            />
          </div>
          <div>
            <label
              htmlFor="fpc-new"
              className="mb-1 block text-sm font-medium text-[var(--foreground)]"
            >
              New password
            </label>
            <Input
              id="fpc-new"
              type={show ? 'text' : 'password'}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              placeholder="Choose a strong password"
              required
            />
          </div>

          {/* Length hint */}
          {next.length > 0 && (
            <p
              className={`flex items-center gap-1.5 text-xs ${
                lengthOk ? 'text-green-600 dark:text-green-400' : 'text-[var(--muted-foreground)]'
              }`}
            >
              {lengthOk ? (
                <FiCheck className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <FiX className="h-3.5 w-3.5 shrink-0" />
              )}
              At least {MIN_LEN} characters
            </p>
          )}

          <div>
            <label
              htmlFor="fpc-confirm"
              className="mb-1 block text-sm font-medium text-[var(--foreground)]"
            >
              Confirm new password
            </label>
            <Input
              id="fpc-confirm"
              type={show ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              placeholder="Re-enter new password"
              required
            />
            {confirm.length > 0 && confirm !== next && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                Passwords don’t match yet.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
          >
            {show ? <FiEyeOff className="h-3.5 w-3.5" /> : <FiEye className="h-3.5 w-3.5" />}
            {show ? 'Hide passwords' : 'Show passwords'}
          </button>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          <Button type="submit" variant="primary" disabled={!canSubmit} className="w-full">
            {submitting ? 'Saving…' : 'Save password & continue'}
          </Button>

          <button
            type="button"
            onClick={() => logout()}
            className="mx-auto flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
          >
            <FiLogOut className="h-3.5 w-3.5" />
            Sign out instead
          </button>
        </form>
      </div>
    </div>
  );
}
