'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  FiClock,
  FiSearch,
  FiCheck,
  FiX,
  FiAlertCircle,
  FiMessageSquare,
  FiLoader,
} from 'react-icons/fi';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { formatLocalDate } from '@/lib/utils/datetime';
import { orgApiService } from '@/lib/api/services/org.service';

const STATUS_CONFIG: Record<
  string,
  { icon: React.ReactNode; bg: string; text: string; message: string }
> = {
  pending: {
    icon: <FiClock className="w-5 h-5 text-amber-600" />,
    bg: 'border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800',
    text: 'text-amber-800 dark:text-amber-200',
    message: 'Your SMS campaign is under review. This typically takes 24-48 hours.',
  },
  in_review: {
    icon: <FiSearch className="w-5 h-5 text-blue-600" />,
    bg: 'border-blue-200 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-800',
    text: 'text-blue-800 dark:text-blue-200',
    message: 'Our team is currently reviewing your SMS campaign submission.',
  },
  approved: {
    icon: <FiCheck className="w-5 h-5 text-green-600" />,
    bg: 'border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800',
    text: 'text-green-800 dark:text-green-200',
    message: 'Your SMS campaign has been approved! SMS messaging is now enabled.',
  },
  rejected: {
    icon: <FiX className="w-5 h-5 text-red-600" />,
    bg: 'border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800',
    text: 'text-red-800 dark:text-red-200',
    message: 'Your SMS campaign was not approved. Please see the reason below.',
  },
  more_info_needed: {
    icon: <FiAlertCircle className="w-5 h-5 text-orange-600" />,
    bg: 'border-orange-200 bg-orange-50 dark:bg-orange-900/20 dark:border-orange-800',
    text: 'text-orange-800 dark:text-orange-200',
    message: 'Additional information is needed. Please review the notes below.',
  },
};

export default function SmsCampaignPage() {
  const {
    data: campaign,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['org', 'sms-campaign'],
    queryFn: () => orgApiService.getSmsCampaign(),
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
        Failed to load SMS campaign. Please try again.
      </div>
    );

  const status = campaign?.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--foreground)]">SMS Campaign</h1>
        <p className="text-[var(--muted-foreground)] mt-1">
          View your SMS campaign registration status
        </p>
      </div>

      {!status ? (
        <Card>
          <CardContent className="p-8 text-center">
            <FiMessageSquare className="w-12 h-12 text-[var(--muted-foreground)] mx-auto mb-4" />
            <p className="text-[var(--muted-foreground)]">
              No SMS campaign has been requested for your organization.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Status Banner */}
          {STATUS_CONFIG[status.status] && (
            <div className={`rounded-xl border p-6 ${STATUS_CONFIG[status.status].bg}`}>
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0 mt-0.5">{STATUS_CONFIG[status.status].icon}</div>
                <div>
                  <p className={`font-semibold ${STATUS_CONFIG[status.status].text}`}>
                    Status: <span className="capitalize">{status.status.replace(/_/g, ' ')}</span>
                  </p>
                  <p className={`text-sm mt-1 ${STATUS_CONFIG[status.status].text} opacity-80`}>
                    {STATUS_CONFIG[status.status].message}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Details */}
          <Card>
            <CardHeader>
              <CardTitle>Campaign Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-4">
                <div>
                  <dt className="text-sm text-[var(--muted-foreground)]">Company</dt>
                  <dd className="text-sm font-medium text-[var(--foreground)] mt-0.5">
                    {status.legalCompanyName}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-[var(--muted-foreground)]">Submitted</dt>
                  <dd className="text-sm text-[var(--foreground)] mt-0.5">
                    {formatLocalDate(status.createdAt)}
                  </dd>
                </div>
                {status.reviewedAt && (
                  <div>
                    <dt className="text-sm text-[var(--muted-foreground)]">Reviewed</dt>
                    <dd className="text-sm text-[var(--foreground)] mt-0.5">
                      {formatLocalDate(status.reviewedAt)}
                    </dd>
                  </div>
                )}
                {status.rejectionReason && (
                  <div>
                    <dt className="text-sm text-[var(--muted-foreground)]">Rejection Reason</dt>
                    <dd className="text-sm text-[var(--danger)] mt-0.5">
                      {status.rejectionReason}
                    </dd>
                  </div>
                )}
                {status.reviewerNotes && (
                  <div>
                    <dt className="text-sm text-[var(--muted-foreground)]">Notes</dt>
                    <dd className="text-sm text-[var(--foreground)] mt-0.5">
                      {status.reviewerNotes}
                    </dd>
                  </div>
                )}
              </dl>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
