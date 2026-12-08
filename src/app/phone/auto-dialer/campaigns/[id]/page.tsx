'use client';

/**
 * Campaign Detail & Live Dashboard
 *
 * Shows campaign stats, call progress, and transcripts.
 * Real-time updates via WebSocket (no polling).
 *
 * @module app/phone/auto-dialer/campaigns/[id]/page
 */

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  FiArrowLeft,
  FiPlay,
  FiSquare,
  FiPause,
  FiRefreshCw,
  FiPhone,
  FiClock,
  FiCheckCircle,
  FiXCircle,
  FiMessageSquare,
  FiDownloadCloud,
} from 'react-icons/fi';
import { Card, CardContent, Button } from '@/components/ui';
import { PageTransition } from '@/components/phone';
import { autodialerService } from '@/lib/api';
import {
  useCampaignsPaginated,
  useCampaignStats,
  useStartCampaign,
  useStopCampaign,
  usePauseCampaign,
  useResumeCampaign,
  useAiCalls,
  useAiCallTranscript,
} from '@/lib/hooks/useCampaigns';
import type { AiCall, AiCallMessage } from '@/lib/api';

export default function CampaignDetailPage() {
  const params = useParams();
  const campaignId = parseInt(params.id as string, 10);
  const [callPage, setCallPage] = useState(1);
  const [expandedCall, setExpandedCall] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const queryClient = useQueryClient();

  const handleSync = async () => {
    setSyncing(true);
    try {
      await autodialerService.syncCampaignResults(campaignId);
      queryClient.invalidateQueries({ queryKey: ['ai-calls'] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
    } catch {
      /* ignore */
    }
    setSyncing(false);
  };

  // Fetch campaign from the list (avoids creating a separate endpoint)
  const { data: campaignsData } = useCampaignsPaginated({});
  const campaign = campaignsData?.campaigns.find((c) => c.id === campaignId);

  const { data: stats } = useCampaignStats(campaignId);
  const { data: callsData } = useAiCalls(campaignId, { page: callPage, limit: 20 });
  const calls = callsData?.calls || [];

  const startCampaign = useStartCampaign();
  const stopCampaign = useStopCampaign();
  const pauseCampaign = usePauseCampaign();
  const resumeCampaign = useResumeCampaign();

  const outcomeIcon: Record<string, React.ReactNode> = {
    answered: <FiCheckCircle className="text-green-400" />,
    transferred: <FiPhone className="text-blue-400" />,
    voicemail: <FiMessageSquare className="text-purple-400" />,
    no_answer: <FiXCircle className="text-yellow-400" />,
    busy: <FiXCircle className="text-orange-400" />,
    failed: <FiXCircle className="text-red-400" />,
  };

  if (!campaign) {
    return (
      <PageTransition>
        <div className="p-6">
          <Link href="/phone/auto-dialer">
            <Button variant="ghost" size="sm">
              <FiArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          </Link>
          <div className="mt-8 text-center text-muted-foreground">
            Campaign not found or loading...
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="space-y-6 p-4 md:p-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/phone/auto-dialer">
              <Button variant="ghost" size="sm">
                <FiArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold">{campaign.name}</h1>
              <p className="text-sm text-muted-foreground">{campaign.description}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSync}
              disabled={syncing}
              title="Sync results from AI platform"
            >
              <FiDownloadCloud className={`mr-2 h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync'}
            </Button>
            {(campaign.status === 'draft' ||
              campaign.status === 'scheduled' ||
              campaign.status === 'completed' ||
              campaign.status === 'cancelled') && (
              <Button
                size="sm"
                onClick={() => startCampaign.mutate(campaignId)}
                disabled={startCampaign.isPending}
              >
                <FiPlay className="mr-2 h-4 w-4" />
                {campaign.status === 'completed' || campaign.status === 'cancelled'
                  ? 'Restart'
                  : 'Start'}
              </Button>
            )}
            {campaign.status === 'running' && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => pauseCampaign.mutate(campaignId)}
                >
                  <FiPause className="mr-2 h-4 w-4" />
                  Pause
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => stopCampaign.mutate(campaignId)}
                >
                  <FiSquare className="mr-2 h-4 w-4 text-red-400" />
                  Stop
                </Button>
              </>
            )}
            {campaign.status === 'paused' && (
              <>
                <Button size="sm" onClick={() => resumeCampaign.mutate(campaignId)}>
                  <FiRefreshCw className="mr-2 h-4 w-4" />
                  Resume
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => stopCampaign.mutate(campaignId)}
                >
                  <FiSquare className="mr-2 h-4 w-4 text-red-400" />
                  Stop
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Total Numbers" value={stats.totalNumbers} />
            <StatCard label="Completed" value={stats.completed} color="text-green-400" />
            <StatCard label="Failed" value={stats.failed} color="text-red-400" />
            <StatCard label="Avg Duration" value={`${stats.averageDuration}s`} />
            <StatCard label="Pending" value={stats.pending} />
            <StatCard label="Answered" value={stats.answered} color="text-blue-400" />
            <StatCard label="No Answer" value={stats.noAnswer} color="text-yellow-400" />
            <StatCard label="Busy" value={stats.busy} color="text-orange-400" />
          </div>
        )}

        {/* AI Calls Table */}
        <Card>
          <CardContent className="p-0">
            <div className="p-4 border-b">
              <h2 className="font-semibold">AI Calls</h2>
              <p className="text-xs text-muted-foreground">
                Results stream in real-time as calls complete
              </p>
            </div>
            {calls.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground text-sm">
                {campaign.status === 'draft'
                  ? 'Start the campaign to begin dialing'
                  : 'No calls yet — waiting for results...'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-muted-foreground text-xs uppercase tracking-wider">
                      <th className="px-4 py-3 text-left">Date & Time</th>
                      <th className="px-4 py-3 text-left">Phone Number</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-left">Duration</th>
                      <th className="px-4 py-3 text-left">Credits</th>
                      <th className="px-4 py-3 text-left">Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calls.map((call) => {
                      const startDate = call.startedAt
                        ? new Date(call.startedAt)
                        : call.createdAt
                          ? new Date(call.createdAt)
                          : null;
                      return (
                        <React.Fragment key={call.id}>
                          <tr
                            className="border-b hover:bg-muted/50 cursor-pointer transition-colors"
                            onClick={() =>
                              setExpandedCall(expandedCall === call.id ? null : call.id)
                            }
                          >
                            <td className="px-4 py-3">
                              {startDate ? (
                                <div>
                                  <div className="text-xs font-medium">
                                    {startDate.toLocaleDateString()}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {startDate.toLocaleTimeString()}
                                  </div>
                                </div>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-mono text-xs">{call.phoneNumber}</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                {outcomeIcon[call.outcome || ''] || null}
                                <span className="capitalize text-xs">
                                  {call.outcome || call.status}
                                </span>
                              </div>
                              {call.callSuccessful !== null && (
                                <div
                                  className={`text-[10px] mt-0.5 ${call.callSuccessful ? 'text-green-400' : 'text-red-400'}`}
                                >
                                  {call.callSuccessful ? 'Successful' : 'Unsuccessful'}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-medium">
                                {call.durationSecs > 0 ? `${call.durationSecs}s` : '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-xs">
                                {call.costCents > 0 ? `${call.costCents} credits` : '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3 max-w-sm">
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {call.transcriptSummary || '—'}
                              </p>
                            </td>
                          </tr>
                          {expandedCall === call.id && (
                            <tr>
                              <td colSpan={6} className="p-0">
                                <TranscriptExpander callId={call.id} />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pagination */}
        {callsData && callsData.totalPages > 1 && (
          <div className="flex justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={callPage <= 1}
              onClick={() => setCallPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="px-4 py-2 text-sm text-muted-foreground">
              Page {callPage} of {callsData.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={callPage >= callsData.totalPages}
              onClick={() => setCallPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </PageTransition>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number | string;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-2xl font-bold ${color || ''}`}>{value}</p>
      </CardContent>
    </Card>
  );
}

function TranscriptExpander({ callId }: { callId: number }) {
  const { data: messages, isLoading } = useAiCallTranscript(callId);

  if (isLoading)
    return <div className="p-4 text-sm text-muted-foreground">Loading transcript...</div>;
  if (!messages || messages.length === 0)
    return <div className="p-4 text-sm text-muted-foreground">No transcript available</div>;

  return (
    <div className="p-4 bg-muted/30 border-t space-y-2 max-h-64 overflow-y-auto">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`flex gap-2 text-sm ${msg.role === 'agent' ? '' : 'justify-end'}`}
        >
          <span
            className={`px-2 py-0.5 text-xs rounded ${msg.role === 'agent' ? 'bg-blue-500/10 text-blue-400' : msg.role === 'user' ? 'bg-green-500/10 text-green-400' : 'bg-purple-500/10 text-purple-400'}`}
          >
            {msg.role}
          </span>
          <span
            className={`max-w-md rounded-lg px-3 py-1.5 ${msg.role === 'agent' ? 'bg-muted' : 'bg-primary/10'}`}
          >
            {msg.message}
          </span>
        </div>
      ))}
    </div>
  );
}
