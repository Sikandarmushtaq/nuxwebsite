'use client';

import React, { useState } from 'react';
import { FiAlertCircle, FiArrowRight } from 'react-icons/fi';
import { useUpdateBusiness } from '@/lib/hooks/useSignup';
import { ApiValidationError } from '@/lib/api/services/onboarding.service';
import { Input, Button, Card, CardContent } from '@/components/ui';
import type { SignupOrderData } from '@/lib/api/services/onboarding.service';

interface Props {
  token: string;
  order: SignupOrderData;
  onContinue: () => void;
}

export default function BusinessEditStep({ token, order, onContinue }: Props) {
  const updateBusiness = useUpdateBusiness(token);
  const [form, setForm] = useState({
    businessName: order.businessName,
    businessNature: order.businessNature,
    contactName: order.contactName,
    contactEmail: order.contactEmail,
    contactPhone: order.contactPhone,
    businessAddress: order.businessAddress || '',
    businessWebsite: order.businessWebsite || '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    if (errors[e.target.name]) {
      setErrors({ ...errors, [e.target.name]: '' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const errs: Record<string, string> = {};
    if (!form.businessName.trim()) errs.businessName = 'Required';
    if (!form.businessNature.trim()) errs.businessNature = 'Required';
    if (!form.contactName.trim()) errs.contactName = 'Required';
    if (!form.contactEmail.trim()) errs.contactEmail = 'Required';
    if (!form.contactPhone.trim()) errs.contactPhone = 'Required';
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    try {
      await updateBusiness.mutateAsync(form);
      onContinue();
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
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <Card>
        <CardContent className="p-8">
          <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">Edit Business Details</h2>
          <p className="text-[var(--muted-foreground)] mb-6 text-sm">
            Update your business information before proceeding.
          </p>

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
                required
              />
              <Input
                label="Business Nature"
                name="businessNature"
                value={form.businessNature}
                onChange={handleChange}
                error={errors.businessNature}
                required
              />
              <Input
                label="Contact Name"
                name="contactName"
                value={form.contactName}
                onChange={handleChange}
                error={errors.contactName}
                required
              />
              <Input
                label="Email"
                name="contactEmail"
                type="email"
                value={form.contactEmail}
                onChange={handleChange}
                error={errors.contactEmail}
                required
              />
              <Input
                label="Phone Number"
                name="contactPhone"
                value={form.contactPhone}
                onChange={handleChange}
                error={errors.contactPhone}
                required
              />
              <Input
                label="Website"
                name="businessWebsite"
                value={form.businessWebsite}
                onChange={handleChange}
                error={errors.businessWebsite}
                placeholder="https://example.com"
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
                />
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <Button type="submit" size="lg" loading={updateBusiness.isPending}>
                {updateBusiness.isPending ? 'Saving...' : 'Save & Continue'}
                {!updateBusiness.isPending && <FiArrowRight className="w-4 h-4 ml-2" />}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
