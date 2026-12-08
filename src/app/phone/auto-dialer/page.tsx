'use client';

/**
 * AI Auto-Dialer — Campaign List Page
 *
 * Main dashboard showing all campaigns with status, stats, and actions.
 * Real-time updates via WebSocket (no polling).
 *
 * @module app/phone/auto-dialer/page
 */

import React, { useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FiPlus,
  FiPlay,
  FiSquare,
  FiPause,
  FiRefreshCw,
  FiTrash2,
  FiCpu,
  FiUsers,
  FiShield,
  FiCopy,
} from 'react-icons/fi';
import { Button as Btn } from '@/components/ui';
import { Card, CardContent, Button, Badge } from '@/components/ui';
import { PageTransition } from '@/components/phone';
import {
  useCampaignsPaginated,
  useStartCampaign,
  useStopCampaign,
  usePauseCampaign,
  useResumeCampaign,
  useDeleteCampaign,
  useAllCampaignStats,
} from '@/lib/hooks/useCampaigns';
import { useAuthStore } from '@/lib/stores/auth';
import type { Campaign, CampaignStatus } from '@/lib/api';

const statusConfig: Record<CampaignStatus, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-gray-500/10 text-gray-400 border-gray-500/20' },
  scheduled: { label: 'Scheduled', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  running: { label: 'Running', color: 'bg-green-500/10 text-green-400 border-green-500/20' },
  paused: { label: 'Paused', color: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' },
  completed: { label: 'Completed', color: 'bg-purple-500/10 text-purple-400 border-purple-500/20' },
  cancelled: { label: 'Cancelled', color: 'bg-red-500/10 text-red-400 border-red-500/20' },
};

export default function AIAutoDialerPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isEnabled = user?.autoDialerEnabled ?? false;
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | undefined>();

  const { data, isLoading } = useCampaignsPaginated({ page, limit: 20, status: statusFilter });
  const campaigns = data?.campaigns || [];
  const campaignIds = campaigns.map((c) => c.id);
  const { data: allStats } = useAllCampaignStats(campaignIds);

  const startCampaign = useStartCampaign();
  const stopCampaign = useStopCampaign();
  const pauseCampaign = usePauseCampaign();
  const resumeCampaign = useResumeCampaign();
  const deleteCampaign = useDeleteCampaign();
  const [deleteConfirm, setDeleteConfirm] = useState<{ id: number; name: string } | null>(null);

  const handleAction = useCallback(
    async (action: string, id: number, name?: string) => {
      switch (action) {
        case 'start':
          await startCampaign.mutateAsync(id);
          break;
        case 'stop':
          await stopCampaign.mutateAsync(id);
          break;
        case 'pause':
          await pauseCampaign.mutateAsync(id);
          break;
        case 'resume':
          await resumeCampaign.mutateAsync(id);
          break;
        case 'delete':
          setDeleteConfirm({ id, name: name || 'this campaign' });
          break;
      }
    },
    [startCampaign, stopCampaign, pauseCampaign, resumeCampaign]
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteConfirm) return;
    await deleteCampaign.mutateAsync(deleteConfirm.id);
    setDeleteConfirm(null);
  }, [deleteConfirm, deleteCampaign]);

  // Gate: if admin hasn't enabled AI dialer for this user
  if (!isEnabled) {
    return (
      <PageTransition>
        <div className="min-h-[70vh] flex items-center justify-center p-4">
          <Card className="max-w-md w-full">
            <CardContent className="py-12 text-center">
              <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto mb-5">
                <FiShield className="h-8 w-8 text-amber-500" />
              </div>
              {/* <h3 className="text-lg font-semibold mb-2">AI Auto-Dialer Not Enabled</h3> */}
              <p className="text-sm text-muted-foreground mb-2">
                Your phone number hasn&apos;t been set up for AI calling yet.
              </p>
              {/* <p className="text-xs text-muted-foreground">
                Contact your administrator to enable the AI Auto-Dialer for your account and import
                your number to the voice platform.
              </p> */}
            </CardContent>
          </Card>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="space-y-6 p-4 md:p-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {/* <h1 className="text-2xl font-bold">AI Auto-Dialer</h1> */}
            <p className="text-sm text-muted-foreground mt-1">
              Manage AI-powered outbound calling campaigns
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/phone/auto-dialer/agents">
              <Button variant="secondary" size="sm">
                <FiCpu className="mr-2 h-4 w-4" />
                Agents
              </Button>
            </Link>
            <Link href="/phone/auto-dialer/dnc">
              <Button variant="secondary" size="sm">
                <FiShield className="mr-2 h-4 w-4" />
                DNC List
              </Button>
            </Link>
            <Link href="/phone/auto-dialer/campaigns/new">
              <Button size="sm">
                <FiPlus className="mr-2 h-4 w-4" />
                New Campaign
              </Button>
            </Link>
          </div>
        </div>

        {/* Status Filter */}
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => setStatusFilter(undefined)}
            className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${!statusFilter ? 'bg-primary text-primary-foreground border-primary' : 'bg-transparent text-muted-foreground border-border hover:border-primary/50'}`}
          >
            All
          </button>
          {Object.entries(statusConfig).map(([key, { label }]) => (
            <button
              key={key}
              onClick={() => setStatusFilter(key as CampaignStatus)}
              className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${statusFilter === key ? 'bg-primary text-primary-foreground border-primary' : 'bg-transparent text-muted-foreground border-border hover:border-primary/50'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Campaign List */}
        {isLoading ? (
          <div className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-6">
                  <div className="h-20 bg-muted rounded" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <FiCpu className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">No campaigns yet</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Create your first AI calling campaign to get started.
              </p>
              <Link href="/phone/auto-dialer/campaigns/new">
                <Button>
                  <FiPlus className="mr-2 h-4 w-4" />
                  Create Campaign
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {campaigns.map((campaign) => {
              const stats = allStats?.[campaign.id];
              const config = statusConfig[campaign.status];

              return (
                <Link key={campaign.id} href={`/phone/auto-dialer/campaigns/${campaign.id}`}>
                  <Card className="hover:border-primary/30 transition-colors cursor-pointer">
                    <CardContent className="p-4 md:p-6">
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2 min-w-0">
                            <h3 className="font-semibold truncate min-w-0">{campaign.name}</h3>
                            <span
                              className={`flex-shrink-0 px-2.5 py-0.5 text-xs rounded-full border ${config.color}`}
                            >
                              {config.label}
                            </span>
                          </div>
                          {campaign.description && (
                            <p className="text-sm text-muted-foreground truncate mb-2">
                              {campaign.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span>
                              <FiUsers className="inline mr-1" />
                              {stats?.totalNumbers || 0} numbers
                            </span>
                            {stats && stats.completed > 0 && (
                              <span className="text-green-400">{stats.completed} completed</span>
                            )}
                            {stats && stats.failed > 0 && (
                              <span className="text-red-400">{stats.failed} failed</span>
                            )}
                            {campaign.startedAt && (
                              <span>
                                Started {new Date(campaign.startedAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div
                          className="flex items-center gap-1 ml-3 flex-shrink-0"
                          onClick={(e) => e.preventDefault()}
                        >
                          {(campaign.status === 'draft' ||
                            campaign.status === 'scheduled' ||
                            campaign.status === 'completed' ||
                            campaign.status === 'cancelled') && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleAction('start', campaign.id)}
                              disabled={startCampaign.isPending}
                              title={
                                campaign.status === 'completed' || campaign.status === 'cancelled'
                                  ? 'Restart campaign'
                                  : 'Start campaign'
                              }
                            >
                              <FiPlay className="h-4 w-4 text-green-400" />
                            </Button>
                          )}
                          {campaign.status === 'running' && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleAction('pause', campaign.id)}
                                title="Pause"
                              >
                                <FiPause className="h-4 w-4 text-yellow-400" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleAction('stop', campaign.id)}
                                title="Stop"
                              >
                                <FiSquare className="h-4 w-4 text-red-400" />
                              </Button>
                            </>
                          )}
                          {campaign.status === 'paused' && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleAction('resume', campaign.id)}
                                title="Resume"
                              >
                                <FiRefreshCw className="h-4 w-4 text-green-400" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleAction('stop', campaign.id)}
                                title="Stop"
                              >
                                <FiSquare className="h-4 w-4 text-red-400" />
                              </Button>
                            </>
                          )}
                          {(campaign.status === 'completed' || campaign.status === 'cancelled') && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Reuse campaign"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                router.push(
                                  `/phone/auto-dialer/campaigns/new?reuse=${campaign.id}`
                                );
                              }}
                            >
                              <FiCopy className="h-4 w-4 text-blue-400" />
                            </Button>
                          )}
                          {campaign.status !== 'running' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleAction('delete', campaign.id, campaign.name)}
                              title="Delete"
                            >
                              <FiTrash2 className="h-4 w-4 text-red-400" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex justify-center gap-2 mt-6">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="px-4 py-2 text-sm text-muted-foreground">
              Page {page} of {data.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirm && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setDeleteConfirm(null)}
          >
            <div
              className="bg-background border rounded-xl shadow-2xl w-full max-w-sm mx-4 p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                <FiTrash2 className="h-6 w-6 text-red-500" />
              </div>
              <h3 className="text-lg font-semibold text-center mb-2">Delete Campaign</h3>
              <p className="text-sm text-muted-foreground text-center mb-6">
                Are you sure you want to delete <strong>{deleteConfirm.name}</strong>? All phone
                numbers and call data in this campaign will be permanently removed.
              </p>
              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setDeleteConfirm(null)}
                >
                  Cancel
                </Button>
                <button
                  className="flex-1 px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
                  onClick={confirmDelete}
                  disabled={deleteCampaign.isPending}
                >
                  {deleteCampaign.isPending ? 'Deleting...' : 'Delete Campaign'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
