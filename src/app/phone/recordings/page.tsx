'use client';

/**
 * Recordings Page (User View)
 *
 * Display call recordings with play and download functionality.
 * Users can view their quota and download recordings but cannot delete them.
 * Managers and admins can also delete recordings.
 *
 * Sub-components extracted to:
 * - UserRecordingPlayer.tsx  (RecordingCard)
 * - UserRecordingsTable.tsx  (QuotaProgress, UserBulkActionsBar, UserRecordingsList)
 *
 * @module app/phone/recordings/page
 */

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  FiDisc,
  FiRefreshCw,
  FiSearch,
  FiAlertCircle,
  FiFilter,
  FiX,
  FiPhoneIncoming,
  FiPhoneOutgoing,
  FiDatabase,
  FiCheckSquare,
  FiSquare,
  FiArrowRight,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { waCallService } from '@/lib/api/services/waCall.service';
import { formatLocalDate } from '@/lib/utils/datetime';
import {
  Card,
  CardContent,
  Button,
  Input,
  Pagination,
  StatsCard,
  StyledSelect,
} from '@/components/ui';
import {
  useRecordingsPaginated,
  useRecordingQuota,
  useMyRecordingStats,
  useDeleteRecording,
  useBulkDeleteRecordings,
  useBulkDownloadPlan,
  usePagination,
  useConfirm,
} from '@/lib/hooks';
import { recordingsService, type Recording, type BulkOperationFilter } from '@/lib/api';
import { downloadFile } from '@/lib/utils/download';
import { toast } from '@/lib/stores/toast';
import { PageTransition } from '@/components/phone';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { QuotaProgress, UserBulkActionsBar, UserRecordingsList } from './UserRecordingsTable';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const formatGB = (gb: number): string => {
  if (gb < 1) return `${Math.round(gb * 1000)}MB`;
  return `${gb.toFixed(1)}GB`;
};

/**
 * Get date group label for a timestamp
 */
const getDateGroup = (timestamp: string): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (msgDate.getTime() === today.getTime()) return 'Today';
  if (msgDate.getTime() === yesterday.getTime()) return 'Yesterday';

  return formatLocalDate(date);
};

type DirectionFilter = '' | 'inbound' | 'outbound';

// ============================================================
// Main Component
// ============================================================

export default function RecordingsPage() {
  // Permission-based delete access (admin + manager only)
  const { isAdmin, isManager } = usePermissions();
  const canDelete = isAdmin || isManager;

  // Bulk selection state (only for managers/admins)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // True when the user has clicked "Select all N matching filter" — actions
  // then operate on the entire filtered set, server-side, instead of
  // `selectedIds`. Cleared whenever the filter or page changes.
  const [isSelectAllMatchingFilter, setIsSelectAllMatchingFilter] = useState(false);
  // Selection mode — when off, no per-row checkboxes render (keeps the list
  // uncluttered, esp. on mobile). Managers tap "Select" to opt in.
  const [selectionMode, setSelectionMode] = useState(false);
  const toggleSelectionMode = useCallback(() => {
    setSelectionMode((m) => {
      if (m) {
        // Exiting selection mode — clear any selection.
        setSelectedIds(new Set());
        setIsSelectAllMatchingFilter(false);
      }
      return !m;
    });
  }, []);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgressLabel, setDownloadProgressLabel] = useState<string | null>(null);

  // Pagination state
  const pagination = usePagination({ initialPageSize: 20 });

  // Search state with debounce
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filter state
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [direction, setDirection] = useState<DirectionFilter>('');
  const [showFilters, setShowFilters] = useState(false);

  // Audio playback state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [pausedId, setPausedId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('recording-playback-speed');
      return saved ? parseFloat(saved) : 1;
    }
    return 1;
  });
  const [audioProgress, setAudioProgress] = useState<Record<string, number>>({});
  const [currentTime, setCurrentTime] = useState<Record<string, number>>({});
  const [audioDurations, setAudioDurations] = useState<Record<string, number>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const downloadingRef = useRef<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Record<string, string>>({});
  // One shared <audio> element — a single element can only ever play one source,
  // so two recordings can never overlap. currentKeyRef tracks which recording it
  // is loaded with.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentKeyRef = useRef<string | null>(null);

  const router = useRouter();

  // WhatsApp recording stats
  const { data: waCallData } = useQuery({
    queryKey: ['wa-calls', 'recording-stats'],
    queryFn: async () => {
      const result = await waCallService.getHistory(200, 0);
      const withRecording = result.calls.filter((c) => c.recordingUrl);
      const totalDuration = withRecording.reduce((sum, c) => sum + (c.durationSecs || 0), 0);
      return { count: withRecording.length, totalDuration };
    },
    staleTime: 60_000,
  });

  // Refs that mirror state -- used inside stable callbacks to avoid deps
  const playingIdRef = useRef(playingId);
  playingIdRef.current = playingId;
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;
  const audioUrlsRef = useRef(audioUrls);
  audioUrlsRef.current = audioUrls;
  // The intended recording, updated SYNCHRONOUSLY the instant a play is
  // requested (playingId only updates on the next render). The switch guards
  // and error handling compare against this, so a losing recording that
  // resolves late can neither hijack nor wipe the winner's state.
  const activeKeyRef = useRef<string | null>(null);

  // Cleanup blob URLs and audio element on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      Object.values(audioUrlsRef.current).forEach((u) => {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    };
  }, []);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      pagination.goToPage(1);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.goToPage is stable from usePagination hook
  }, [searchQuery]);

  // Reset page on filter change
  useEffect(() => {
    pagination.goToPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, direction]);

  // Fetch recordings with pagination
  const {
    data: recordingsData,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useRecordingsPaginated({
    page: pagination.page,
    limit: pagination.pageSize,
    search: debouncedSearch || undefined,
    direction: direction || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });

  // Fetch quota status
  const { data: quota, isLoading: quotaLoading } = useRecordingQuota();

  // Fetch stats
  const { data: stats } = useMyRecordingStats();

  // Delete mutation (only for managers/admins)
  const deleteRecording = useDeleteRecording();
  const bulkDelete = useBulkDeleteRecordings();
  const bulkDownloadPlan = useBulkDownloadPlan();
  const { confirm } = useConfirm();

  // Update total items when data changes
  useEffect(() => {
    if (recordingsData?.total !== undefined) {
      pagination.setTotalItems(recordingsData.total);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.setTotalItems is stable from usePagination hook
  }, [recordingsData?.total]);

  const handleSpeedChange = useCallback(() => {
    setPlaybackSpeed((prev) => {
      const idx = PLAYBACK_SPEEDS.indexOf(prev);
      const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
      localStorage.setItem('recording-playback-speed', String(next));
      // Update the currently playing audio
      if (audioRef.current) audioRef.current.playbackRate = next;
      return next;
    });
  }, []);

  // Recordings from response
  const recordings = recordingsData?.recordings || [];

  const hasActiveFilters = !!(startDate || endDate || direction);

  const clearFilters = useCallback(() => {
    setStartDate('');
    setEndDate('');
    setDirection('');
  }, []);

  // Group recordings by date
  const groupedRecordings = useMemo(() => {
    const groups: { label: string; items: Recording[] }[] = [];
    let currentGroup: string | null = null;

    for (const rec of recordings) {
      const group = getDateGroup(rec.startTime);
      if (group !== currentGroup) {
        groups.push({ label: group, items: [rec] });
        currentGroup = group;
      } else {
        groups[groups.length - 1].items.push(rec);
      }
    }

    return groups;
  }, [recordings]);

  // ============================================================
  // Audio Handlers
  // ============================================================

  // The single shared audio element, created lazily with its listeners bound
  // ONCE. timeupdate/loadedmetadata/ended read currentKeyRef so they always
  // update the row the element is currently loaded with.
  const ensureAudio = useCallback((): HTMLAudioElement => {
    if (audioRef.current) return audioRef.current;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.addEventListener('timeupdate', () => {
      const key = currentKeyRef.current;
      if (key && audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setAudioProgress((prev) => ({ ...prev, [key]: (audio.currentTime / audio.duration) * 100 }));
        setCurrentTime((prev) => ({ ...prev, [key]: audio.currentTime }));
      }
    });
    audio.addEventListener('loadedmetadata', () => {
      const key = currentKeyRef.current;
      if (key && audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setAudioDurations((prev) => ({ ...prev, [key]: audio.duration }));
      }
    });
    audio.addEventListener('ended', () => {
      const key = currentKeyRef.current;
      activeKeyRef.current = null;
      setPlayingId(null);
      setPausedId(null);
      if (key) {
        setAudioProgress((prev) => ({ ...prev, [key]: 0 }));
        setCurrentTime((prev) => ({ ...prev, [key]: 0 }));
      }
    });
    audioRef.current = audio;
    return audio;
  }, []);

  // Audio playback. ONE element ⇒ two recordings can never overlap; pointing it
  // at a new source stops the previous automatically. activeKeyRef (set
  // synchronously) is the source of truth for "the recording the user last
  // chose", so a superseded click's late load/play callbacks bail cleanly.
  const togglePlay = useCallback(
    async (recording: Recording) => {
      const recKey = recording.id;
      const audio = ensureAudio();

      // Toggle off the currently-playing recording.
      if (playingIdRef.current === recKey) {
        activeKeyRef.current = null;
        audio.pause();
        setPlayingId(null);
        setPausedId(recKey);
        return;
      }

      // Claim the element for this recording synchronously, stopping whatever
      // was playing.
      activeKeyRef.current = recKey;
      audio.pause();
      setPlayingId(recKey);
      setPausedId(null);

      // Point it at this recording unless it's already loaded with it (resuming
      // from pause keeps the buffered position). Prefer streaming:
      //  - S3-backed recordings stream direct from Spaces (presigned URL);
      //  - otherwise the same-origin proxy /stream endpoint (progressive).
      if (currentKeyRef.current !== recKey) {
        const src =
          audioUrlsRef.current[recKey] ||
          (recording.audioUrl?.includes('digitaloceanspaces.com')
            ? recording.audioUrl
            : recordingsService.getPlaybackStreamUrl(recording.id));
        setAudioUrls((prev) => {
          const existing = prev[recKey];
          if (existing && existing !== src && existing.startsWith('blob:')) {
            URL.revokeObjectURL(existing);
          }
          return { ...prev, [recKey]: src };
        });
        currentKeyRef.current = recKey;
        audio.src = src;
      }
      audio.playbackRate = playbackSpeedRef.current;

      const spinnerTimeout = setTimeout(() => {
        if (activeKeyRef.current === recKey) setLoadingId(recKey);
      }, 250);

      try {
        await audio.play();
        clearTimeout(spinnerTimeout);
        setLoadingId(null);
        // Superseded while buffering → the newer click owns the element now.
        if (activeKeyRef.current !== recKey) return;
        setPlayingId(recKey);
      } catch {
        clearTimeout(spinnerTimeout);
        setLoadingId(null);
        // Superseded (our src was replaced → AbortError): stay silent.
        if (activeKeyRef.current !== recKey) return;
        // Genuine failure on a progressive stream → fall back to a full,
        // authenticated blob download (always works) and retry once.
        if (!audio.src.startsWith('blob:')) {
          try {
            const blob = await recordingsService.getAudio(recording.id);
            if (activeKeyRef.current !== recKey) return;
            const blobUrl = URL.createObjectURL(blob);
            setAudioUrls((prev) => ({ ...prev, [recKey]: blobUrl }));
            audio.src = blobUrl;
            audio.playbackRate = playbackSpeedRef.current;
            await audio.play();
            if (activeKeyRef.current !== recKey) return;
            setPlayingId(recKey);
            return;
          } catch {
            if (activeKeyRef.current !== recKey) return;
          }
        }
        setPlayingId(null);
        toast.error('Unable to play recording. The file may be unavailable.');
      }
    },
    [ensureAudio]
  );

  const handleSeek = useCallback((recKey: string, e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || currentKeyRef.current !== recKey || !audio.duration || !isFinite(audio.duration))
      return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = clickX / rect.width;
    audio.currentTime = ratio * audio.duration;
  }, []);

  const handleDownload = useCallback(async (recording: Recording) => {
    if (downloadingRef.current === recording.id) return;
    downloadingRef.current = recording.id;
    setDownloadingId(recording.id);
    try {
      const blob = await recordingsService.getAudio(recording.id);
      const blobUrl = URL.createObjectURL(blob);
      const filename = `recording-${recording.id}.wav`;
      downloadFile({
        blobOrUrl: blobUrl,
        filename,
      });
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (err) {
      toast.error('Unable to download recording. Please try again.');
    } finally {
      downloadingRef.current = null;
      setDownloadingId(null);
    }
  }, []);

  const handleDelete = useCallback(
    async (recording: Recording) => {
      const confirmed = await confirm({
        title: 'Delete Recording',
        message: `Are you sure you want to delete this recording? This action cannot be undone.`,
        confirmText: 'Delete',
        variant: 'danger',
      });

      if (confirmed) {
        try {
          await deleteRecording.mutateAsync(recording.id);
          toast.success('Recording deleted');
        } catch (err) {
          toast.error('Failed to delete recording');
        }
      }
    },
    [confirm, deleteRecording]
  );

  // ============================================================
  // Bulk Selection Handlers (Managers/Admins only)
  // ============================================================

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    const allIds = recordings.map((r) => r.id);
    const allSelected = allIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allIds));
    }
    // Page-scoped toggle always exits all-matching-filter mode.
    setIsSelectAllMatchingFilter(false);
  }, [recordings, selectedIds]);

  // The current filter as the server understands it. Sent to bulk endpoints
  // so server-side enumeration matches what the user is seeing on screen.
  const currentFilter = useMemo<BulkOperationFilter>(
    () => ({
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      direction: direction || undefined,
      search: debouncedSearch || undefined,
    }),
    [startDate, endDate, direction, debouncedSearch]
  );

  const handleSelectAllMatchingFilter = useCallback(() => {
    // Virtual selection — UI is sourced from `isSelectAllMatchingFilter`,
    // so individual `selectedIds` doesn't need to grow to match.
    setIsSelectAllMatchingFilter(true);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setIsSelectAllMatchingFilter(false);
  }, []);

  // Clear selection (both real and virtual) when page or filter changes —
  // otherwise the user could end up with a "selected" set that doesn't match
  // what they're looking at.
  useEffect(() => {
    setSelectedIds(new Set());
    setIsSelectAllMatchingFilter(false);
  }, [pagination.page, debouncedSearch, startDate, endDate, direction]);

  /**
   * Fetch the ZIP and trigger a Chrome-native download. The function
   * resolves only AFTER the browser has the full blob in memory and the
   * download bar has been shown — so awaiting it gives the caller a
   * real-time signal of "is the download visible to the user yet". No
   * artificial delays, no settling timers.
   *
   * Why fetch+blob (not iframe / `<a href>`):
   *  - Iframe is fire-and-forget; the JS can't observe whether Chrome
   *    actually surfaced the download. The button would re-enable while
   *    the user still sees nothing happening.
   *  - With fetch, the awaited promise tracks the entire transfer; the
   *    moment it resolves we know the download bar is visible.
   *
   * Trade-off: the ZIP is buffered in memory before being handed to the
   * browser. Each batch is bounded at ~100 recordings (~20-50MB typical),
   * which is fine for browsers; we never hold more than one batch's
   * worth at a time. Object URL is revoked after 30s so the blob can be
   * garbage-collected once Chrome has copied it to disk.
   *
   * (Download managers like IDM that hook the browser may or may not
   * intercept this flow — that's not the experience we optimize for.)
   */
  const triggerDirectDownload = useCallback(async (url: string): Promise<void> => {
    const response = await fetch(url, { credentials: 'include' });
    if (!response.ok) {
      throw new Error(`Download failed: HTTP ${response.status}`);
    }
    const blob = await response.blob();

    // Parse filename from Content-Disposition (server sets it; CORS
    // exposes it). Quoted-string form is what archiver/express produce;
    // the fallback covers any future server-side change.
    const cd = response.headers.get('content-disposition') || '';
    const match = cd.match(/filename="?([^";]+)"?/);
    const filename = match ? match[1] : 'recordings.zip';

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Hold the object URL long enough for Chrome to copy the blob into
    // its downloads folder. 30s is generous for our batch sizes; revoking
    // earlier on slow disks could truncate the file.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
  }, []);

  const handleBulkDownload = useCallback(async () => {
    if (!isSelectAllMatchingFilter && selectedIds.size === 0) return;

    setIsDownloading(true);
    setDownloadProgressLabel(null);

    try {
      // ids-mode fast path: schema caps the array at 100, so the result
      // is ALWAYS a single batch. No /plan round trip needed — we go
      // straight to /token and fire the iframe. This is the click→
      // download path and it must be a single round trip (~200-300ms)
      // for the experience to feel instant.
      if (!isSelectAllMatchingFilter) {
        // Single-batch fast path: token mint + fetched-and-handed-off ZIP.
        // The await on triggerDirectDownload keeps the button locked
        // until Chrome has actually shown the download — no fake delay.
        setDownloadProgressLabel('Preparing...');
        const downloadUrl = await recordingsService.getBulkDownloadUrl({
          mode: 'ids',
          ids: Array.from(selectedIds),
        });
        await triggerDirectDownload(downloadUrl);
        toast.success('Download started');
        return;
      }

      // Filter-mode (select-all-matching-filter): we DO need the count
      // up front because we may have to confirm a multi-ZIP download
      // with the user before committing. The /plan response is what
      // populates the modal copy ("X recordings → Y ZIPs").
      const plan = await bulkDownloadPlan.mutateAsync({
        mode: 'filter',
        filter: currentFilter,
      });

      if (plan.totalCount === 0) {
        toast.info('No recordings to download');
        return;
      }

      if (plan.batchCount > 1) {
        const confirmed = await confirm({
          title: 'Download Recordings',
          message: `${plan.totalCount} recordings will be packaged into ${plan.batchCount} ZIP files of up to ${plan.batchSize} each. Your browser will start the downloads sequentially. Continue?`,
          confirmText: `Download ${plan.batchCount} ZIPs`,
        });
        if (!confirmed) return;
      }

      // Loop the batches. The 1.5s breather is ONLY between batches —
      // first batch fires immediately, no artificial wait.
      let succeeded = 0;
      let failed = 0;

      for (let batch = 0; batch < plan.batchCount; batch++) {
        setDownloadProgressLabel(`Part ${batch + 1} of ${plan.batchCount}`);
        try {
          const downloadUrl = await recordingsService.getBulkDownloadUrl({
            mode: 'filter',
            filter: currentFilter,
            batch,
          });
          await triggerDirectDownload(downloadUrl);
          succeeded++;
        } catch (err) {
          console.error(`Bulk download batch ${batch + 1} failed:`, err);
          failed++;
        }
        if (batch < plan.batchCount - 1) {
          // Browsers pop-block multiple downloads fired back-to-back;
          // 1.5s spacing lets each one settle into the downloads bar
          // before the next iframe spawns.
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }

      if (failed === 0) {
        toast.success(
          plan.batchCount === 1
            ? `Download started`
            : `Started ${succeeded} ZIP downloads (${plan.totalCount} recordings)`
        );
      } else {
        toast.error(`Started ${succeeded} downloads, ${failed} failed to start.`);
      }
    } catch (err) {
      console.error('Bulk download failed:', err);
      toast.error('Failed to download recordings');
    } finally {
      setIsDownloading(false);
      setDownloadProgressLabel(null);
    }
  }, [
    isSelectAllMatchingFilter,
    selectedIds,
    currentFilter,
    bulkDownloadPlan,
    confirm,
    triggerDirectDownload,
  ]);

  const handleBulkDelete = useCallback(async () => {
    const totalCount = isSelectAllMatchingFilter ? (recordingsData?.total ?? 0) : selectedIds.size;

    if (totalCount === 0) return;

    const confirmed = await confirm({
      title: 'Delete Selected Recordings',
      message: `Are you sure you want to delete ${totalCount} recording${totalCount > 1 ? 's' : ''}? This action cannot be undone.`,
      confirmText: totalCount > 1 ? `Delete ${totalCount}` : 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;

    const input = isSelectAllMatchingFilter
      ? ({ mode: 'filter', filter: currentFilter } as const)
      : ({ mode: 'ids', ids: Array.from(selectedIds) } as const);

    // Optimistic flow: clear selection NOW, fire mutation without
    // awaiting. The mutation's onMutate hook (in useBulkDeleteRecordings)
    // synchronously removes the rows from the cached list, so the user
    // sees the recordings gone instantly. Server processes in the
    // background; success/error toasts come through the callbacks.
    // On error, the mutation hook restores the cache snapshot it saved
    // before the optimistic update.
    handleClearSelection();
    toast.info(`Deleting ${totalCount} recording${totalCount > 1 ? 's' : ''}...`, {
      duration: 3000,
    });

    bulkDelete.mutate(input, {
      onSuccess: (result) => {
        if (result.truncated) {
          // filter mode hit the 5000-record safety cap. The list refetch
          // queued by `onSettled` in the hook will surface the remaining
          // matches; this toast tells the user what to do next.
          toast.error(
            `Deleted ${result.successCount}. More recordings still match — narrow your filter or run delete again.`,
            { duration: 8000 }
          );
        } else if (result.failCount === 0) {
          toast.success(
            `${result.successCount} recording${result.successCount !== 1 ? 's' : ''} deleted`
          );
        } else {
          toast.error(`Deleted ${result.successCount}, failed ${result.failCount}`, {
            duration: 8000,
          });
        }
      },
      onError: (err) => {
        console.error('Bulk delete failed:', err);
        toast.error('Failed to delete recordings — list restored', { duration: 6000 });
      },
    });
  }, [
    isSelectAllMatchingFilter,
    selectedIds,
    currentFilter,
    recordingsData?.total,
    bulkDelete,
    confirm,
    handleClearSelection,
  ]);

  // ============================================================
  // Render Logic
  // ============================================================

  const showLoading = isLoading && recordings.length === 0;
  const showContent = !showLoading && recordings.length > 0;
  const showEmpty =
    !showLoading &&
    !error &&
    recordings.length === 0 &&
    recordingsData?.extensionConfigured !== false;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[var(--foreground)]">Recordings</h1>
            <p className="text-[var(--muted-foreground)] mt-1">
              {recordingsData?.total !== undefined && (
                <span>{recordingsData.total.toLocaleString()} total recordings</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {canDelete && (
              <Button
                variant={selectionMode ? 'primary' : 'secondary'}
                size="sm"
                onClick={toggleSelectionMode}
                aria-pressed={selectionMode}
              >
                {selectionMode ? 'Done' : 'Select'}
              </Button>
            )}
            <Button
              variant="secondary"
              size="icon"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label="Refresh recordings"
            >
              <FiRefreshCw
                className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>

        {/* Extension Not Configured Banner */}
        {recordingsData?.extensionConfigured === false && (
          <Card className="border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20">
            <CardContent className="p-6">
              <div className="flex items-start gap-3">
                <FiAlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                <div>
                  <h3 className="font-semibold text-amber-800 dark:text-amber-200">
                    Phone Extension Not Configured
                  </h3>
                  <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                    Your account doesn&apos;t have a phone extension assigned yet. Contact your
                    administrator to set up your extension for recordings access.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Quota Progress */}
        {quota && quota.extensionConfigured && (
          <QuotaProgress
            usedGB={quota.usedGB}
            limitGB={quota.limitGB}
            percentUsed={quota.percentUsed}
            status={quota.status}
            canRecord={quota.canRecord}
            hasOrganization={quota.hasOrganization}
          />
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatsCard
            icon={FiDisc}
            iconBgClass="bg-blue-100 dark:bg-blue-900"
            iconColorClass="text-blue-600 dark:text-blue-400"
            value={stats?.total !== undefined ? stats.total.toLocaleString() : '\u2014'}
            label="Total Recordings"
          />
          <StatsCard
            icon={FiPhoneIncoming}
            iconBgClass="bg-green-100 dark:bg-green-900"
            iconColorClass="text-green-600 dark:text-green-400"
            value={stats?.inbound !== undefined ? stats.inbound.toLocaleString() : '\u2014'}
            label="Inbound"
          />
          <StatsCard
            icon={FiPhoneOutgoing}
            iconBgClass="bg-blue-100 dark:bg-blue-900/30"
            iconColorClass="text-blue-600"
            value={stats?.outbound !== undefined ? stats.outbound.toLocaleString() : '\u2014'}
            label="Outbound"
          />
          <StatsCard
            icon={FiDatabase}
            iconBgClass="bg-purple-100 dark:bg-purple-900"
            iconColorClass="text-purple-600 dark:text-purple-400"
            value={
              quota?.remainingGB !== undefined
                ? `${formatGB(quota.remainingGB)}`
                : '\u2014'
            }
            label="Storage Left"
          />
        </div>

        {/* WhatsApp Recordings Card */}
        {(waCallData?.count ?? 0) > 0 && (
          <button
            onClick={() => router.push('/phone/whatsapp-calls')}
            className="w-full flex items-center gap-4 p-4 rounded-xl bg-green-500/5 border border-green-500/20 hover:bg-green-500/10 transition-colors text-left"
          >
            <div className="w-10 h-10 rounded-lg bg-green-500/10 flex items-center justify-center flex-shrink-0">
              <FaWhatsapp className="w-5 h-5 text-green-500" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">
                {waCallData!.count} WhatsApp Recording{waCallData!.count !== 1 ? 's' : ''}
              </p>
              <p className="text-xs text-[var(--muted-foreground)]">
                {Math.round((waCallData!.totalDuration / 60) * 10) / 10} minutes of WA call
                recordings included in your storage quota
              </p>
            </div>
            <FiArrowRight className="w-4 h-4 text-green-500 flex-shrink-0" />
          </button>
        )}

        {/* Search + Filter Toggle */}
        <div className="flex items-center gap-2">
          <div className="w-full max-w-md">
            <Input
              placeholder="Search recordings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              leftIcon={<FiSearch className="w-4 h-4" aria-hidden="true" />}
              aria-label="Search recordings by caller"
            />
          </div>
          <Button
            variant={showFilters ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
            aria-label="Toggle filters"
          >
            <FiFilter className="w-4 h-4" />
            {hasActiveFilters && (
              <span className="ml-1 px-1.5 py-0.5 text-xs rounded-full bg-[var(--primary-600)] text-white">
                {[startDate, endDate, direction].filter(Boolean).length}
              </span>
            )}
          </Button>
        </div>

        {/* Filters (togglable) */}
        {showFilters && (
          <div className="flex flex-wrap gap-4 p-4 rounded-lg border border-[var(--border)] bg-[var(--card)]">
            <div>
              <label className="text-xs font-medium text-[var(--muted-foreground)] mb-1 block">
                From
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--background)] text-sm text-[var(--foreground)]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--muted-foreground)] mb-1 block">
                To
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--background)] text-sm text-[var(--foreground)]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[var(--muted-foreground)] mb-1 block">
                Direction
              </label>
              <StyledSelect
                value={direction}
                onChange={(v) => setDirection(v as DirectionFilter)}
                className="w-auto bg-[var(--background)]"
              >
                <option value="">All Directions</option>
                <option value="inbound">Inbound</option>
                <option value="outbound">Outbound</option>
              </StyledSelect>
            </div>
            {hasActiveFilters && (
              <div className="flex items-end">
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <FiX className="w-4 h-4 mr-1" />
                  Clear Filters
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Error State */}
        {error && recordings.length === 0 && (
          <div className="text-center py-4 text-[var(--danger)]" role="alert">
            {error.message}
          </div>
        )}

        {/* Loading State */}
        {showLoading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-[var(--primary-600)] border-t-transparent" />
          </div>
        )}

        {/* Empty State */}
        {showEmpty && (
          <Card>
            <CardContent className="p-8 text-center text-[var(--muted-foreground)]">
              {searchQuery || hasActiveFilters
                ? 'No recordings match your filters'
                : 'No recordings yet'}
            </CardContent>
          </Card>
        )}

        {/* Bulk Actions Bar — only while in selection mode */}
        {canDelete && selectionMode && showContent && (
          <UserBulkActionsBar
            recordings={recordings}
            selectedIds={selectedIds}
            totalMatchingFilter={recordingsData?.total ?? 0}
            isSelectAllMatchingFilter={isSelectAllMatchingFilter}
            hasActiveScope={hasActiveFilters || !!debouncedSearch}
            isDownloading={isDownloading}
            isDeleting={deleteRecording.isPending || bulkDelete.isPending}
            downloadProgressLabel={downloadProgressLabel}
            onToggleSelectAll={toggleSelectAll}
            onSelectAllMatchingFilter={handleSelectAllMatchingFilter}
            onClearSelection={handleClearSelection}
            onBulkDownload={handleBulkDownload}
            onBulkDelete={handleBulkDelete}
          />
        )}

        {/* Recording List */}
        {showContent && (
          <>
            <UserRecordingsList
              groupedRecordings={groupedRecordings}
              canDelete={canDelete}
              selectionMode={selectionMode}
              selectedIds={selectedIds}
              playingId={playingId}
              pausedId={pausedId}
              loadingId={loadingId}
              downloadingId={downloadingId}
              deletingId={deleteRecording.isPending ? 'pending' : null}
              deletingVariables={deleteRecording.variables}
              audioProgress={audioProgress}
              currentTime={currentTime}
              audioDurations={audioDurations}
              playbackSpeed={playbackSpeed}
              onSpeedChange={handleSpeedChange}
              onTogglePlay={togglePlay}
              onSeek={handleSeek}
              onDownload={handleDownload}
              onDelete={handleDelete}
              onToggleSelection={toggleSelection}
            />

            {/* Pagination */}
            <div className="mt-6 pt-4 border-t border-[var(--border)]">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                hasNextPage={pagination.hasNextPage}
                hasPreviousPage={pagination.hasPreviousPage}
                pageRange={pagination.pageRange}
                onPageChange={pagination.goToPage}
                onPageSizeChange={pagination.setPageSize}
                disabled={isFetching}
                showPageSizeSelector={true}
                showTotalItems={true}
              />
            </div>
          </>
        )}
      </div>
    </PageTransition>
  );
}
