'use client';

import React from 'react';
import Link from 'next/link';

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="border-b border-[var(--border)] bg-[var(--card)]/80 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link href="/" className="text-2xl font-bold text-[var(--primary-600)]">
              NuxCall
            </Link>
            <Link href="/login" className="text-sm text-[var(--muted-foreground)] hover:text-[var(--primary-600)] transition-colors">
              Already have an account? Sign in
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
