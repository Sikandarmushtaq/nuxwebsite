'use client';

/**
 * WhatsApp Call History Page
 *
 * Displays WhatsApp call logs with real-time updates via WebSocket.
 * Mirrors the SIP History page pattern — no polling.
 *
 * @module app/phone/whatsapp-calls/page
 */

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  FiPhone,
  FiPhoneIncoming,
  FiPhoneOutgoing,
  FiPhoneMissed,
  FiPhoneOff,
  FiClock,
  FiRefreshCw,
  FiChevronLeft,
  FiChevronRight,
  FiSearch,
  FiX,
  FiLoader,
  FiLock,
} from 'react-icons/fi';
import { useWaStatus } from '@/lib/hooks';
import { FaWhatsapp } from 'react-icons/fa';
import { Card, CardContent, CardHeader, StyledSelect } from '@/components/ui';
import { CallDirectionBadge } from '@/components/ui/CallStatusIcon';
import { PageTransition } from '@/components/phone';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { waCallService } from '@/lib/api/services/waCall.service';
import { useContactDisplayName } from '@/lib/hooks/useContactName';
import { useAuthStore } from '@/lib/stores';
import { formatPhoneNumber } from '@/lib/utils/phone';
import type { WaCallRecord } from '@/lib/whatsapp-call/types';

// ============================================================
// Query keys
// ============================================================

// Not exported: Next.js page files may only export `default` + a fixed set of
// route config names. Exporting this react-query keys object made the webpack
// production build fail type validation. It's only used in this file anyway.
const waCallsKeys = {
  all: ['wa-calls'] as const,
  history: (page: number, limit: number, search: string, direction: string, status: string) =>
    ['wa-calls', 'history', page, limit, search, direction, status] as const,
};

// ============================================================
// Helpers
// ============================================================

function formatDuration(secs: number): string {
  if (!secs || secs <= 0) return '-';
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}

function getCallIcon(direction: string, status: string) {
  if (status === 'missed') return <FiPhoneMissed className="w-4 h-4 text-red-500" />;
  if (status === 'failed' || status === 'rejected')
    return <FiPhoneOff className="w-4 h-4 text-red-400" />;
  if (direction === 'outbound') return <FiPhoneOutgoing className="w-4 h-4 text-blue-500" />;
  return <FiPhoneIncoming className="w-4 h-4 text-green-500" />;
}

function getStatusBadge(status: string) {
  const map: Record<string, { label: string; color: string }> = {
    ringing: { label: 'Ringing', color: 'bg-yellow-500/10 text-yellow-600' },
    answered: { label: 'Answered', color: 'bg-green-500/10 text-green-600' },
    ended: { label: 'Completed', color: 'bg-[var(--muted)] text-[var(--muted-foreground)]' },
    missed: { label: 'Missed', color: 'bg-red-500/10 text-red-600' },
    rejected: { label: 'Rejected', color: 'bg-red-500/10 text-red-500' },
    failed: { label: 'Failed', color: 'bg-red-500/10 text-red-400' },
  };
  const info = map[status] || {
    label: status,
    color: 'bg-[var(--muted)] text-[var(--muted-foreground)]',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${info.color}`}>
      {info.label}
    </span>
  );
}

// ============================================================
// Call Row
// ============================================================

function CallRow({
  call,
  onRecordingDeleted,
}: {
  call: WaCallRecord;
  onRecordingDeleted: () => void;
}) {
  const displayName = useContactDisplayName(call.customerNumber, call.customerName ?? undefined);
  // Truthy check — TINYINT(1) comes back as number 1, not boolean true.
  const isMasked = useAuthStore((state) => !!state.user?.waPhoneMaskEnabled);

  return (
    <div className="px-4 py-3 hover:bg-[var(--muted)]/30 transition-colors border-b border-[var(--border)] last:border-0 space-y-2">
      {/* Top row: call info */}
      <div className="flex items-center gap-3">
        {/* Direction icon */}
        <div className="flex-shrink-0 w-9 h-9 rounded-full bg-green-500/10 flex items-center justify-center">
          {getCallIcon(call.direction, call.status)}
        </div>

        {/* Contact info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{displayName}</span>
            <FaWhatsapp className="w-3 h-3 text-green-500 flex-shrink-0" />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted-foreground)]">
            {/* Phone subtitle hidden in privacy mode — display name above
                already carries the masked stub (Customer ••••1997). */}
            {!isMasked && <span>{formatPhoneNumber(call.customerNumber)}</span>}
            <CallDirectionBadge
              direction={call.direction === 'outbound' ? 'outbound' : 'inbound'}
            />
            {/* On mobile, duration + time fold into this line; the dedicated
                right-side columns are hidden < sm so the top row can't overflow. */}
            {call.durationSecs > 0 && (
              <span className="sm:hidden font-mono">· {formatDuration(call.durationSecs)}</span>
            )}
            <span className="sm:hidden">· {formatRelativeTime(call.startedAt)}</span>
          </div>
        </div>

        {/* Status */}
        <div className="flex-shrink-0">{getStatusBadge(call.status)}</div>

        {/* Duration — desktop column (folded into the meta line on mobile) */}
        <div className="hidden sm:block flex-shrink-0 w-14 text-right">
          <span className="text-sm font-mono text-[var(--muted-foreground)]">
            {formatDuration(call.durationSecs)}
          </span>
        </div>

        {/* Time — desktop column (folded into the meta line on mobile) */}
        <div className="hidden sm:block flex-shrink-0 w-20 text-right">
          <span className="text-xs text-[var(--muted-foreground)]">
            {formatRelativeTime(call.startedAt)}
          </span>
        </div>
      </div>

      {/* Bottom row: recording player (full width) */}
      {call.recordingUrl && (
        <div className="pl-12">
          <RecordingPlayer callId={call.callId} onDeleted={onRecordingDeleted} />
        </div>
      )}
    </div>
  );
}

// ============================================================
// Recording Player — fetches signed URL on demand
// ============================================================

function RecordingPlayer({ callId, onDeleted }: { callId: string; onDeleted?: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  // Distinct from isPlaying: the audio element has been told to play
  // (or is mid-seek) but no audio is actually coming out yet because
  // the bytes are still streaming in. For short recordings this state
  // flicks through in milliseconds and the user never sees it; for long
  // recordings on a slow connection it can sit here for several seconds.
  // Without a visible signal the user clicks Play, sees nothing happen,
  // and assumes the player is broken — driving them to retry, which
  // resets the buffer and makes it worse.
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const loadUrl = useCallback(async () => {
    if (url) return;
    setLoading(true);
    setError(false);
    try {
      const signedUrl = await waCallService.getRecordingUrl(callId);
      setUrl(signedUrl);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [callId, url]);

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      // Optimistically flip the buffering flag on click — the browser
      // may not emit `waiting` if it starts the network fetch synchronously,
      // so without this the user could click Play and see nothing change
      // until audio actually starts. We clear it once `playing` fires (or
      // the play() call rejects).
      setBuffering(true);
      audioRef.current.play().catch(() => {
        setBuffering(false);
        setError(true);
      });
    }
  }, [isPlaying]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const t = parseFloat(e.target.value);
    audioRef.current.currentTime = t;
    setCurrentTime(t);
  }, []);

  const [downloading, setDownloading] = useState(false);

  const handleDownload = useCallback(async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      // Download through backend proxy (authenticated, no CORS issues)
      const blob = await waCallService.downloadRecording(callId);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `wa-recording-${callId.replace(/[^a-zA-Z0-9]/g, '').slice(-12)}.webm`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      }, 1000);
    } catch (err) {
      console.error('[RecordingPlayer] Download failed:', err);
    } finally {
      setDownloading(false);
    }
  }, [callId, downloading]);

  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleDelete = useCallback(async () => {
    if (deleting) return;
    setDeleting(true);
    setShowDeleteConfirm(false);
    try {
      await waCallService.deleteRecording(callId);
      onDeleted?.();
    } catch (err) {
      console.error('[RecordingPlayer] Delete failed:', err);
    } finally {
      setDeleting(false);
    }
  }, [callId, deleting, onDeleted]);

  const fmtTime = (s: number) => {
    if (!isFinite(s) || isNaN(s)) return '--:--';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  // WebM from MediaRecorder often has Infinity duration until fully loaded.
  // Fix: seek to a huge value to force the browser to calculate real duration.
  const fixDuration = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || (isFinite(audio.duration) && audio.duration > 0)) return;
    audio.currentTime = 1e10; // Seek to end
    const onSeeked = () => {
      if (audio && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
      audio.currentTime = 0; // Seek back to start
      audio.removeEventListener('seeked', onSeeked);
    };
    audio.addEventListener('seeked', onSeeked);
  }, []);

  // Player UI — loaded
  if (url) {
    return (
      <div className="flex items-center gap-2 min-w-[220px]">
        {/* Hidden audio element */}
        <audio
          ref={audioRef}
          src={url}
          preload="metadata"
          onLoadedMetadata={() => {
            if (audioRef.current) {
              const d = audioRef.current.duration;
              if (isFinite(d) && d > 0) {
                setDuration(d);
              } else {
                fixDuration();
              }
            }
          }}
          onTimeUpdate={() => {
            if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
          }}
          onPlay={() => setIsPlaying(true)}
          onPause={() => {
            setIsPlaying(false);
            setBuffering(false);
          }}
          onEnded={() => {
            setIsPlaying(false);
            setBuffering(false);
            setCurrentTime(0);
          }}
          // `waiting` fires when the audio needs more data and stalls,
          // `seeking` fires during a user-initiated seek (also stalls).
          // Both should show the spinner so the user knows audio is
          // being fetched, not just stuck.
          onWaiting={() => setBuffering(true)}
          onSeeking={() => setBuffering(true)}
          // `playing` is the authoritative "audio is actually coming out
          // of the speakers" event — clears the spinner regardless of
          // which buffering path put it on the screen.
          onPlaying={() => setBuffering(false)}
          onCanPlay={() => setBuffering(false)}
          onSeeked={() => setBuffering(false)}
          onError={() => {
            setBuffering(false);
            setError(true);
          }}
        />

        {/* Play/Pause — shows a spinner overlay while audio is buffering
            (initial load on long recordings, mid-stream stalls, or after
            a seek). The button stays clickable so the user can cancel by
            pausing — pausing also clears the buffering state. */}
        <button
          onClick={togglePlay}
          className="w-7 h-7 rounded-full bg-green-500 hover:bg-green-600 flex items-center justify-center flex-shrink-0 transition-colors"
          title={buffering ? 'Loading...' : isPlaying ? 'Pause' : 'Play'}
        >
          {buffering ? (
            <FiLoader className="w-3.5 h-3.5 text-white animate-spin" />
          ) : isPlaying ? (
            <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          ) : (
            <svg className="w-3 h-3 text-white ml-0.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        {/* Time + Seek */}
        <div className="flex-1 min-w-0">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            onChange={handleSeek}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-[var(--border)] accent-green-500"
            style={{ accentColor: '#22c55e' }}
          />
          <div className="flex justify-between mt-0.5">
            <span className="text-[10px] text-[var(--muted-foreground)] font-mono">
              {fmtTime(currentTime)}
            </span>
            <span className="text-[10px] text-[var(--muted-foreground)] font-mono">
              {duration > 0 ? fmtTime(duration) : '--:--'}
            </span>
          </div>
        </div>

        {/* Download */}
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="w-7 h-7 rounded-lg hover:bg-[var(--muted)] flex items-center justify-center flex-shrink-0 transition-colors text-[var(--muted-foreground)] hover:text-[var(--foreground)] disabled:opacity-50"
          title="Download recording"
        >
          {downloading ? (
            <FiLoader className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          )}
        </button>

        {/* Delete */}
        {showDeleteConfirm ? (
          <div className="flex items-center gap-1 ml-1">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="px-2 py-0.5 text-[10px] font-medium rounded bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </button>
            <button
              onClick={() => setShowDeleteConfirm(false)}
              className="px-2 py-0.5 text-[10px] font-medium rounded bg-[var(--muted)] text-[var(--muted-foreground)] hover:bg-[var(--border)] transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowDeleteConfirm(true)}
            disabled={deleting}
            className="w-7 h-7 rounded-lg hover:bg-red-500/10 flex items-center justify-center flex-shrink-0 transition-colors text-[var(--muted-foreground)] hover:text-red-500 disabled:opacity-50"
            title="Delete recording"
          >
            {deleting ? (
              <FiLoader className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <svg
                className="w-3.5 h-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              </svg>
            )}
          </button>
        )}
      </div>
    );
  }

  if (error) {
    return <span className="text-xs text-red-400">Failed to load</span>;
  }

  // Load button
  return (
    <button
      onClick={loadUrl}
      disabled={loading}
      className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-green-500/10 text-green-600 hover:bg-green-500/20 transition-colors disabled:opacity-50"
    >
      {loading ? (
        <FiLoader className="w-3 h-3 animate-spin" />
      ) : (
        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
      )}
      {loading ? 'Loading...' : 'Play'}
    </button>
  );
}

// ============================================================
// Stats Card
// ============================================================

function StatsCard({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${color}`}>{icon}</div>
      <div>
        <p className="text-lg font-bold">{value}</p>
        <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function WhatsAppCallHistoryPage() {
  const { data: waStatus, isLoading: waStatusLoading } = useWaStatus();

  // Block access if WA is not enabled for this user
  if (waStatusLoading) {
    return (
      <div className="h-[calc(100dvh-8rem)] flex items-center justify-center">
        <FiLoader className="w-6 h-6 animate-spin text-green-500" />
      </div>
    );
  }

  if (!waStatus?.waEnabled) {
    return (
      <div className="h-[calc(100dvh-8rem)] flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-[var(--card)] border border-[var(--border)] flex items-center justify-center">
            <FiLock className="w-8 h-8 text-[var(--muted-foreground)]" />
          </div>
          <h2 className="text-xl font-bold mb-2">WhatsApp Calls</h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            WhatsApp is not enabled on your account. Contact your administrator to enable this
            feature.
          </p>
        </div>
      </div>
    );
  }

  return <WhatsAppCallHistoryContent />;
}

function WhatsAppCallHistoryContent() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const limit = 20;

  // Mark all missed calls as read when visiting this page
  useEffect(() => {
    waCallService
      .markMissedAsRead()
      .then(() => {
        // Refresh the bell icon's missed calls query
        queryClient.invalidateQueries({ queryKey: ['wa-calls', 'unread-missed'] });
      })
      .catch(() => {
        // Ignore — mark-read is best-effort
      });
  }, [queryClient]);

  // Debounce search
  const searchTimeout = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setDebouncedSearch(value);
      setPage(1);
    }, 300);
  }, []);

  // Fetch call history
  const { data, isLoading, isFetching } = useQuery({
    queryKey: waCallsKeys.history(page, limit, debouncedSearch, directionFilter, statusFilter),
    queryFn: async () => {
      const result = await waCallService.getHistory(limit, (page - 1) * limit);
      return result;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const calls = data?.calls ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  // Fetch stats separately (counts ALL calls, not just current page)
  const { data: stats } = useQuery({
    queryKey: [...waCallsKeys.all, 'stats'],
    queryFn: () => waCallService.getStats(),
    staleTime: 30_000,
  });

  // Filter client-side (backend doesn't support filters yet — simple approach)
  const filteredCalls = useMemo(() => {
    let result = calls;
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase();
      result = result.filter(
        (c) => c.customerNumber.includes(q) || (c.customerName?.toLowerCase().includes(q) ?? false)
      );
    }
    if (directionFilter !== 'all') {
      result = result.filter((c) => c.direction === directionFilter);
    }
    if (statusFilter !== 'all') {
      result = result.filter((c) => c.status === statusFilter);
    }
    return result;
  }, [calls, debouncedSearch, directionFilter, statusFilter]);

  const handleRefresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: waCallsKeys.all });
  }, [queryClient]);

  const hasFilters = debouncedSearch || directionFilter !== 'all' || statusFilter !== 'all';

  return (
    <PageTransition>
      <div className="space-y-6 pb-32">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center">
              <FaWhatsapp className="w-5 h-5 text-green-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold">WhatsApp Calls</h1>
              <p className="text-sm text-[var(--muted-foreground)]">
                {total} total call{total !== 1 ? 's' : ''}
              </p>
            </div>
          </div>
          <button
            onClick={handleRefresh}
            disabled={isFetching}
            className="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg border border-[var(--border)] hover:bg-[var(--muted)] transition-colors disabled:opacity-50"
          >
            <FiRefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatsCard
            icon={<FiPhone className="w-4 h-4 text-green-500" />}
            label="Total"
            value={stats?.total ?? 0}
            color="bg-green-500/10"
          />
          <StatsCard
            icon={<FiPhoneIncoming className="w-4 h-4 text-blue-500" />}
            label="Inbound"
            value={stats?.inbound ?? 0}
            color="bg-blue-500/10"
          />
          <StatsCard
            icon={<FiPhoneOutgoing className="w-4 h-4 text-purple-500" />}
            label="Outbound"
            value={stats?.outbound ?? 0}
            color="bg-purple-500/10"
          />
          <StatsCard
            icon={<FiPhoneMissed className="w-4 h-4 text-red-500" />}
            label="Missed"
            value={stats?.missed ?? 0}
            color="bg-red-500/10"
          />
        </div>

        {/* Call List */}
        <Card>
          <CardHeader className="pb-0">
            <div className="flex flex-col sm:flex-row gap-3">
              {/* Search */}
              <div className="relative flex-1">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                <input
                  type="text"
                  placeholder="Search by number or name..."
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-[var(--border)] bg-transparent focus:outline-none focus:ring-2 focus:ring-green-500/30"
                />
                {search && (
                  <button
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Filters */}
              <div className="flex gap-2">
                <StyledSelect
                  value={directionFilter}
                  onChange={(v) => {
                    setDirectionFilter(v);
                    setPage(1);
                  }}
                  className="w-auto bg-[var(--background)]"
                >
                  <option value="all">All Directions</option>
                  <option value="inbound">Inbound</option>
                  <option value="outbound">Outbound</option>
                </StyledSelect>
                <StyledSelect
                  value={statusFilter}
                  onChange={(v) => {
                    setStatusFilter(v);
                    setPage(1);
                  }}
                  className="w-auto bg-[var(--background)]"
                >
                  <option value="all">All Status</option>
                  <option value="ended">Completed</option>
                  <option value="missed">Missed</option>
                  <option value="rejected">Rejected</option>
                  <option value="failed">Failed</option>
                </StyledSelect>
                {hasFilters && (
                  <button
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setDirectionFilter('all');
                      setStatusFilter('all');
                      setPage(1);
                    }}
                    className="px-3 py-2 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 mt-3">
            {isLoading ? (
              <div className="flex items-center justify-center py-16">
                <FiLoader className="w-6 h-6 animate-spin text-green-500" />
              </div>
            ) : filteredCalls.length === 0 ? (
              <div className="text-center py-16">
                <FaWhatsapp className="w-12 h-12 mx-auto mb-3 text-[var(--muted-foreground)] opacity-30" />
                <p className="text-sm text-[var(--muted-foreground)]">
                  {hasFilters ? 'No calls match your filters' : 'No WhatsApp calls yet'}
                </p>
              </div>
            ) : (
              <>
                {filteredCalls.map((call) => (
                  <CallRow key={call.id} call={call} onRecordingDeleted={handleRefresh} />
                ))}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border)]">
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Page {page} of {totalPages} ({total} calls)
                    </p>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page <= 1}
                        className="p-1.5 rounded-lg hover:bg-[var(--muted)] disabled:opacity-30 transition-colors"
                      >
                        <FiChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page >= totalPages}
                        className="p-1.5 rounded-lg hover:bg-[var(--muted)] disabled:opacity-30 transition-colors"
                      >
                        <FiChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
