'use client';

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { FiAlertCircle } from 'react-icons/fi';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import { useCreateOrder } from '@/lib/hooks/useSignup';
import { ApiValidationError } from '@/lib/api/services/onboarding.service';
import { Input } from '@/components/ui';
import { Button } from '@/components/ui';
import { Card, CardContent } from '@/components/ui';

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '';
const IS_DEV = process.env.NODE_ENV === 'development';

interface FormState {
  businessName: string;
  businessNature: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessAddress: string;
  businessWebsite: string;
  password: string;
  confirmPassword: string;
  tosAccepted: boolean;
}

const INITIAL_FORM: FormState = {
  businessName: '',
  businessNature: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  businessAddress: '',
  businessWebsite: '',
  password: '',
  confirmPassword: '',
  tosAccepted: false,
};

export default function BusinessDetailsStep() {
  const router = useRouter();
  const createOrder = useCreateOrder();
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [captchaToken, setCaptchaToken] = useState<string>('');
  const turnstileRef = useRef<TurnstileInstance>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (errors[e.target.name]) {
      setErrors({ ...errors, [e.target.name]: '' });
    }
  };

  // SSOT with the backend Zod schema in onboarding.schema.ts:12. If you
  // tighten / loosen one you must mirror the other; otherwise the form
  // accepts what the server rejects (or vice-versa) and the user sees
  // either a confusing 400 or a silently-too-weak password.
  // Matches the server regex in onboarding.schema.ts — 8+ chars with at
  // least one letter and one number. Kept here as well so the form
  // doesn't have to bounce a 400 off the API just to surface the rule.
  const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

  const validate = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!form.businessName.trim()) errs.businessName = 'Required';
    if (!form.businessNature.trim()) errs.businessNature = 'Required';
    if (!form.contactName.trim()) errs.contactName = 'Required';
    if (!form.contactEmail.trim()) errs.contactEmail = 'Required';
    if (!form.contactPhone.trim()) errs.contactPhone = 'Required';
    if (!form.password) {
      errs.password = 'Required';
    } else if (form.password.length < 8) {
      errs.password = 'Password must be at least 8 characters';
    } else if (!PASSWORD_REGEX.test(form.password)) {
      // Match the server's rejection message exactly so a server-side
      // 400 (if anything slips through) reads identically to the
      // client-side hint.
      errs.password = 'Password must include at least one letter and one number';
    }
    if (form.password !== form.confirmPassword) errs.confirmPassword = 'Passwords do not match';
    if (!form.tosAccepted) errs.tosAccepted = 'You must accept the Terms of Service';
    if (!IS_DEV && !captchaToken) errs.captcha = 'Please complete the verification';
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const newErrors = validate();
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    try {
      const result = await createOrder.mutateAsync({
        ...form,
        captchaToken: captchaToken || 'dev-bypass',
        tosAccepted: true,
      });
      router.push(`/signup/${result.data.token}`);
    } catch (err: unknown) {
      if (err instanceof ApiValidationError) {
        const fieldErrors: Record<string, string> = {};
        for (const { field, message } of err.fields) {
          fieldErrors[field] = message;
        }
        setErrors(fieldErrors);
      } else {
        const message = err instanceof Error ? err.message : 'Something went wrong';
        setErrors({ _form: message });
      }
      turnstileRef.current?.reset();
      setCaptchaToken('');
    }
  };

  return (
    <Card>
      <CardContent className="p-8">
        <form onSubmit={handleSubmit}>
          {errors._form && (
            <div className="mb-6 flex items-start gap-3 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/10 p-4">
              <FiAlertCircle className="w-5 h-5 text-[var(--danger)] mt-0.5 shrink-0" />
              <p className="text-sm text-[var(--danger)]">{errors._form}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Input
              label="Business Name"
              name="businessName"
              value={form.businessName}
              onChange={handleChange}
              error={errors.businessName}
              placeholder="e.g. Carter Realty Group"
              required
            />
            <Input
              label="Business Nature"
              name="businessNature"
              value={form.businessNature}
              onChange={handleChange}
              error={errors.businessNature}
              placeholder="Real Estate, Marketing, etc."
              required
            />
            <Input
              label="Contact Name"
              name="contactName"
              value={form.contactName}
              onChange={handleChange}
              error={errors.contactName}
              placeholder="e.g. Michael Carter"
              required
            />
            <Input
              label="Email"
              name="contactEmail"
              type="email"
              value={form.contactEmail}
              onChange={handleChange}
              error={errors.contactEmail}
              placeholder="e.g. michael@company.com"
              required
            />
            <Input
              label="Your Contact Phone"
              name="contactPhone"
              value={form.contactPhone}
              onChange={handleChange}
              error={errors.contactPhone}
              placeholder="e.g. +1 202 555 0147"
              hint="A number where we can reach you about your account."
              required
            />
            <Input
              label="Website"
              name="businessWebsite"
              value={form.businessWebsite}
              onChange={handleChange}
              placeholder="e.g. https://yourcompany.com"
            />
            <div className="md:col-span-2">
              <label
                htmlFor="businessAddress"
                className="block text-sm font-medium text-[var(--foreground)] mb-1.5"
              >
                Business Address
              </label>
              <textarea
                id="businessAddress"
                name="businessAddress"
                value={form.businessAddress}
                onChange={handleChange}
                className="flex w-full rounded-lg border border-[var(--border)] bg-[var(--input)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-transparent"
                rows={2}
                placeholder="123 Main St, City, State, ZIP"
              />
            </div>
            <Input
              label="Password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              error={errors.password}
              hint="At least 8 characters, with one letter and one number"
              required
            />
            <Input
              label="Confirm Password"
              name="confirmPassword"
              type="password"
              value={form.confirmPassword}
              onChange={handleChange}
              error={errors.confirmPassword}
              required
            />
          </div>

          {TURNSTILE_SITE_KEY && (
            <div className="mt-6">
              <Turnstile
                ref={turnstileRef}
                siteKey={TURNSTILE_SITE_KEY}
                onSuccess={(token) => {
                  setCaptchaToken(token);
                  if (errors.captcha) setErrors((prev) => ({ ...prev, captcha: '' }));
                }}
                onExpire={() => setCaptchaToken('')}
                options={{ theme: 'auto', size: 'normal' }}
              />
              {errors.captcha && (
                <p className="mt-1.5 text-sm text-[var(--danger)]" role="alert">
                  {errors.captcha}
                </p>
              )}
            </div>
          )}

          <div className="mt-6">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.tosAccepted}
                onChange={(e) => setForm({ ...form, tosAccepted: e.target.checked })}
                className="mt-1 h-4 w-4 rounded border-[var(--border)] text-[var(--primary-600)] focus:ring-[var(--primary-600)]"
              />
              <span className="text-sm text-[var(--muted-foreground)]">
                I agree to the Terms of Service and Privacy Policy
              </span>
            </label>
            {errors.tosAccepted && (
              <p className="mt-1.5 text-sm text-[var(--danger)]" role="alert">
                {errors.tosAccepted}
              </p>
            )}
          </div>

          <div className="mt-8 flex justify-end">
            <Button type="submit" size="lg" loading={createOrder.isPending}>
              {createOrder.isPending ? 'Creating...' : 'Continue'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
