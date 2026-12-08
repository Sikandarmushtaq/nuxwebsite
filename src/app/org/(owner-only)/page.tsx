'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FiUsers,
  FiPhone,
  FiMessageSquare,
  FiClock,
  FiCheckCircle,
  FiLoader,
} from 'react-icons/fi';
import { Card, CardContent } from '@/components/ui';
import { orgApiService } from '@/lib/api/services/org.service';

export default function OrgDashboard() {
  const {
    data: dashboard,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['org', 'dashboard'],
    queryFn: () => orgApiService.getDashboard(),
    staleTime: 30_000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <FiLoader className="w-8 h-8 animate-spin text-[var(--primary-600)]" />
      </div>
    );
  }

  if (isError)
    return (
      <div className="p-8 text-center text-[var(--danger)]">
        Failed to load dashboard. Please try again.
      </div>
    );

  const stats = dashboard?.data;
  const isPending = stats?.organizationStatus === 'pending';

  return (
    <div className="space-y-6">
      {isPending && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 p-6">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 bg-amber-100 dark:bg-amber-900/40 rounded-full flex items-center justify-center flex-shrink-0">
              <FiClock className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <h3 className="font-semibold text-amber-800 dark:text-amber-200">
                Account Under Review
              </h3>
              <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                Your account is being verified by our team. This typically takes 24-48 hours.
                You&apos;ll receive an email once approved.
              </p>
              <p className="text-sm text-amber-600 dark:text-amber-400 mt-2">
                Need help? Contact{' '}
                <a href="mailto:support@bitnexdial.com" className="underline font-medium">
                  support@bitnexdial.com
                </a>
              </p>
            </div>
          </div>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-[var(--foreground)]">
          {stats?.organizationName || 'Organization'} Dashboard
        </h1>
        <p className="text-[var(--muted-foreground)] mt-1">Overview of your organization</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center ${isPending ? 'bg-amber-100 dark:bg-amber-900/30' : 'bg-emerald-100 dark:bg-emerald-900/30'}`}
              >
                {isPending ? (
                  <FiClock className="w-5 h-5 text-amber-600" />
                ) : (
                  <FiCheckCircle className="w-5 h-5 text-emerald-600" />
                )}
              </div>
              <div>
                <p className="text-sm text-[var(--muted-foreground)]">Status</p>
                <p
                  className={`text-lg font-bold ${isPending ? 'text-amber-600' : 'text-emerald-600'}`}
                >
                  {isPending ? 'Pending' : 'Active'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-blue-100 dark:bg-blue-900/30">
                <FiUsers className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-[var(--muted-foreground)]">Team Members</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">
                  {stats?.totalUsers ?? 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-indigo-100 dark:bg-indigo-900/30">
                <FiPhone className="w-5 h-5 text-indigo-600" />
              </div>
              <div>
                <p className="text-sm text-[var(--muted-foreground)]">Phone Numbers</p>
                <p className="text-2xl font-bold text-[var(--foreground)]">
                  {stats?.activeNumbers ?? 0}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-purple-100 dark:bg-purple-900/30">
                <FiMessageSquare className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-[var(--muted-foreground)]">SMS Campaign</p>
                <p className="text-lg font-bold text-[var(--foreground)] capitalize">
                  {stats?.smsCampaignStatus?.replace(/_/g, ' ') || 'Not Requested'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
