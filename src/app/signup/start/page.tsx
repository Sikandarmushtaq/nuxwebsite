'use client';

import React from 'react';
import LeadSignupForm from '@/components/signup/LeadSignupForm';

export default function SignupStartPage() {
  return (
    <div className="max-w-2xl mx-auto">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-[var(--foreground)] mb-2">Request Your Dialers</h1>
        <p className="text-[var(--muted-foreground)]">
          Tell us what you need and we&apos;ll get you set up.
        </p>
      </div>
      <LeadSignupForm />
    </div>
  );
}
