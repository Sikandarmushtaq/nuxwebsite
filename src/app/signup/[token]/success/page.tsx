'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { FiCheckCircle } from 'react-icons/fi';
import { useSignupStatus } from '@/lib/hooks/useSignup';
import { Card, CardContent, Button } from '@/components/ui';
import Link from 'next/link';

export default function SignupSuccessPage() {
  const params = useParams();
  const token = params.token as string;
  const { data: status } = useSignupStatus(token);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh]">
      <Card className="max-w-md w-full">
        <CardContent className="p-8 text-center">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <FiCheckCircle className="w-8 h-8 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--foreground)] mb-4">Payment Successful!</h1>
          <p className="text-[var(--muted-foreground)] mb-6">
            Your account is being set up. You&apos;ll receive an email once verification is complete
            (typically 24-48 hours).
          </p>
          {status?.status && (
            <div className="rounded-lg bg-[var(--primary-600)]/10 p-4 mb-4">
              <p className="text-sm font-medium text-[var(--primary-600)]">
                Status: <span className="capitalize">{status.status.replace(/_/g, ' ')}</span>
              </p>
            </div>
          )}
          {status?.contactEmail && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 p-4 mb-6 text-left">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)] mb-2">
                When you sign in
              </p>
              <p className="text-sm text-[var(--foreground)]">
                Use <span className="font-semibold break-all">{status.contactEmail}</span> and the
                password you just created. If you forget it, choose &quot;Forgot password&quot; on
                the login page.
              </p>
            </div>
          )}
          <Link href="/login">
            <Button>Go to Login</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
