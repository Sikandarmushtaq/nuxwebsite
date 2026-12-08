'use client';

/**
 * Voicemail Page
 *
 * Display and manage voicemail messages with play, download, and delete functionality.
 * Features professional pagination with server-side data fetching.
 *
 * @module app/phone/voicemail/page
 */

import React, { useState, useCallback, useEffect, useRef, memo, useMemo } from 'react';
import {
  FiPlay,
  FiPause,
  FiDownload,
  FiTrash2,
  FiPhone,
  FiClock,
  FiVoicemail,
  FiRefreshCw,
  FiSearch,
  FiLoader,
  FiAlertCircle,
  FiCheckCircle,
  FiFilter,
  FiX,
  FiMail,
  FiInbox,
} from 'react-icons/fi';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Pagination,
  StatsCard,
  StyledSelect,
} from '@/components/ui';
import {
  useVoicemailsPaginated,
  useVoicemailCounts,
  useDeleteVoicemail,
  useDeleteVoicemails,
  useMarkVoicemailAsRead,
  useMarkAllVoicemailsAsRead,
  usePagination,
  useContactDisplayName,
  useConfirm,
} from '@/lib/hooks';
import { voicemailService, type Voicemail } from '@/lib/api';
import { formatConversationTime } from '@/lib/utils/datetime';
import { downloadFile, getVoicemailFilename } from '@/lib/utils/download';
import { PageTransition } from '@/components/phone';
import { toast } from '@/lib/stores/toast';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

// ============================================================
// Utility Functions
// ============================================================

const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const formatShortDuration = (seconds: number): string => {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
};

/**
 * Get date group label for a timestamp
 */
const getDateGroup = (timestamp: number): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today.getTime() - 86400000);
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (msgDate.getTime() === today.getTime()) return 'Today';
  if (msgDate.getTime() === yesterday.getTime()) return 'Yesterday';

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

type FolderFilter = '' | 'INBOX' | 'Old';

// ============================================================
// Main Component
// ============================================================

export default function VoicemailPage() {
  // Pagination state
  const pagination = usePagination({ initialPageSize: 20 });

  // Search state with debounce
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Filter state
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [folder, setFolder] = useState<FolderFilter>('');
  const [showFilters, setShowFilters] = useState(false);

  // Selection state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Audio playback state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [pausedId, setPausedId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('voicemail-playback-speed');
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
  const audioRefs = useRef<Record<string, HTMLAudioElement>>({});

  // Refs that mirror state — used inside stable callbacks to avoid deps
  const playingIdRef = useRef(playingId);
  playingIdRef.current = playingId;
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;
  const audioUrlsRef = useRef(audioUrls);
  audioUrlsRef.current = audioUrls;

  // Cleanup blob URLs and audio elements on unmount
  useEffect(() => {
    return () => {
      Object.values(audioRefs.current).forEach((audio) => {
        audio.pause();
        audio.src = '';
      });
      // Revoke all blob URLs to prevent memory leaks
      // Access via closure since this runs on unmount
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
  }, [startDate, endDate, folder]);

  // Fetch voicemails with pagination
  const {
    data: voicemailData,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useVoicemailsPaginated({
    page: pagination.page,
    limit: pagination.pageSize,
    search: debouncedSearch || undefined,
    folder: folder || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });

  // Fetch counts for stats
  const { data: counts } = useVoicemailCounts();

  // Update total items when data changes
  useEffect(() => {
    if (voicemailData?.total !== undefined) {
      pagination.setTotalItems(voicemailData.total);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.setTotalItems is stable from usePagination hook
  }, [voicemailData?.total]);

  // Mutations
  const deleteVoicemail = useDeleteVoicemail();
  const deleteVoicemails = useDeleteVoicemails();
  const markAsRead = useMarkVoicemailAsRead();
  const markAllAsRead = useMarkAllVoicemailsAsRead();
  const { confirm } = useConfirm();

  const handleSpeedChange = useCallback(() => {
    setPlaybackSpeed((prev) => {
      const idx = PLAYBACK_SPEEDS.indexOf(prev);
      const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
      localStorage.setItem('voicemail-playback-speed', String(next));
      // Update any currently playing audio
      Object.values(audioRefs.current).forEach((audio) => {
        if (audio) audio.playbackRate = next;
      });
      return next;
    });
  }, []);

  // Voicemails from response
  const voicemails = voicemailData?.voicemails || [];

  // Compute stats
  const totalCount = counts?.total ?? undefined;
  const unreadCount = counts?.unread ?? undefined;
  const readCount =
    totalCount !== undefined && unreadCount !== undefined ? totalCount - unreadCount : undefined;
  const avgDuration = useMemo(() => {
    if (voicemails.length === 0) return 0;
    const totalDur = voicemails.reduce((acc, v) => acc + (v.duration || 0), 0);
    return Math.round(totalDur / voicemails.length);
  }, [voicemails]);

  const hasActiveFilters = !!(startDate || endDate || folder);

  const clearFilters = useCallback(() => {
    setStartDate('');
    setEndDate('');
    setFolder('');
  }, []);

  // Group voicemails by date
  const groupedVoicemails = useMemo(() => {
    const groups: { label: string; items: Voicemail[] }[] = [];
    let currentGroup: string | null = null;

    for (const vm of voicemails) {
      const group = getDateGroup(vm.origTime);
      if (group !== currentGroup) {
        groups.push({ label: group, items: [vm] });
        currentGroup = group;
      } else {
        groups[groups.length - 1].items.push(vm);
      }
    }

    return groups;
  }, [voicemails]);

  // ============================================================
  // Selection Handlers
  // ============================================================

  const toggleSelection = useCallback((vmKey: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(vmKey)) {
        next.delete(vmKey);
      } else {
        next.add(vmKey);
      }
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (selectedIds.size === voicemails.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(voicemails.map((v) => v.id)));
    }
  }, [voicemails, selectedIds.size]);

  const cancelSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleBatchDelete = useCallback(async () => {
    if (selectedIds.size === 0) return;

    const confirmed = await confirm({
      title: 'Delete Voicemails',
      message: `Are you sure you want to delete ${selectedIds.size} voicemail${selectedIds.size > 1 ? 's' : ''}?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!confirmed) return;

    // Stop playback if any selected voicemail is playing
    if (playingIdRef.current) {
      const playingMsgId = voicemails.find((v) => v.id === playingIdRef.current)?.id;
      if (playingMsgId && selectedIds.has(playingMsgId)) {
        audioRefs.current[playingIdRef.current]?.pause();
        setPlayingId(null);
      }
    }

    const ids = voicemails
      .filter((v) => selectedIds.has(v.id))
      .map((v) => ({ extension: v.extension, msgId: v.id }));

    try {
      await deleteVoicemails.mutateAsync(ids);
      toast.success(`${ids.length} voicemail${ids.length > 1 ? 's' : ''} deleted`);
      cancelSelection();
    } catch {
      toast.error('Failed to delete voicemails. Please try again.');
    }
  }, [selectedIds, voicemails, deleteVoicemails, confirm, cancelSelection]);

  // ============================================================
  // Audio Handlers
  // ============================================================

  const togglePlay = useCallback(
    async (voicemail: Voicemail) => {
      const vmKey = voicemail.id;

      if (playingIdRef.current === vmKey) {
        if (audioRefs.current[vmKey]) {
          audioRefs.current[vmKey].pause();
        }
        setPlayingId(null);
        setPausedId(vmKey);
      } else {
        if (playingIdRef.current && audioRefs.current[playingIdRef.current]) {
          audioRefs.current[playingIdRef.current].pause();
        }

        // Optimistic: show playing state immediately for crisp feel
        setPlayingId(vmKey);
        setPausedId(null);

        // Delayed spinner: only show loading indicator if fetch takes >250ms
        let spinnerTimeout: ReturnType<typeof setTimeout> | null = null;

        try {
          if (!audioRefs.current[vmKey]) {
            spinnerTimeout = setTimeout(() => setLoadingId(vmKey), 250);

            // Fetch audio if not cached
            let blobUrl = audioUrlsRef.current[vmKey];
            if (!blobUrl) {
              if (voicemail.audioUrl && voicemail.audioUrl.includes('digitaloceanspaces.com')) {
                blobUrl = voicemail.audioUrl;
              } else {
                const blob = await voicemailService.getAudio(voicemail.extension, voicemail.id);
                blobUrl = URL.createObjectURL(blob);
              }
              setAudioUrls((prev) => {
                const existing = prev[vmKey];
                if (existing && existing.startsWith('blob:')) {
                  URL.revokeObjectURL(existing);
                }
                return { ...prev, [vmKey]: blobUrl };
              });
            }

            const audio = new Audio(blobUrl);

            await new Promise<void>((resolve, reject) => {
              const onLoaded = () => {
                audio.removeEventListener('loadedmetadata', onLoaded);
                audio.removeEventListener('error', onError);
                resolve();
              };
              const onError = (e: Event) => {
                audio.removeEventListener('loadedmetadata', onLoaded);
                audio.removeEventListener('error', onError);
                reject(e);
              };
              audio.addEventListener('loadedmetadata', onLoaded);
              audio.addEventListener('error', onError);
            });

            if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
              setAudioDurations((prev) => ({ ...prev, [vmKey]: audio.duration }));
            }

            audio.addEventListener('timeupdate', () => {
              if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
                setAudioProgress((prev) => ({
                  ...prev,
                  [vmKey]: (audio.currentTime / audio.duration) * 100,
                }));
                setCurrentTime((prev) => ({
                  ...prev,
                  [vmKey]: audio.currentTime,
                }));
              }
            });

            audio.addEventListener('ended', () => {
              setPlayingId(null);
              setPausedId(null);
              setAudioProgress((prev) => ({ ...prev, [vmKey]: 0 }));
              setCurrentTime((prev) => ({ ...prev, [vmKey]: 0 }));
            });

            audioRefs.current[vmKey] = audio;
            if (spinnerTimeout) clearTimeout(spinnerTimeout);
            setLoadingId(null);
          }

          audioRefs.current[vmKey].playbackRate = playbackSpeedRef.current;
          await audioRefs.current[vmKey].play();
          setPlayingId(vmKey);

          // Mark as read when played
          if (!voicemail.read) {
            markAsRead.mutate({ extension: voicemail.extension, msgId: voicemail.id });
          }
        } catch (err) {
          if (spinnerTimeout) clearTimeout(spinnerTimeout);
          setLoadingId(null);
          setPlayingId(null);
          toast.error('Unable to play voicemail. The file may be unavailable.');
        }
      }
    },
    [markAsRead]
  );

  const handleSeek = useCallback((vmKey: string, e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRefs.current[vmKey];
    if (!audio || !audio.duration || !isFinite(audio.duration)) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = clickX / rect.width;
    audio.currentTime = ratio * audio.duration;
  }, []);

  const handleDownload = useCallback(async (voicemail: Voicemail) => {
    if (downloadingRef.current === voicemail.id) return;
    downloadingRef.current = voicemail.id;
    setDownloadingId(voicemail.id);
    try {
      const blob = await voicemailService.getAudio(voicemail.extension, voicemail.id);
      const blobUrl = URL.createObjectURL(blob);
      downloadFile({
        blobOrUrl: blobUrl,
        filename: getVoicemailFilename(voicemail),
      });
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (err) {
      toast.error('Unable to download voicemail. Please try again.');
    } finally {
      downloadingRef.current = null;
      setDownloadingId(null);
    }
  }, []);

  const handleDelete = useCallback(
    async (voicemail: Voicemail) => {
      const confirmed = await confirm({
        title: 'Delete Voicemail',
        message: 'Are you sure you want to delete this voicemail?',
        confirmText: 'Delete',
        variant: 'danger',
      });
      if (!confirmed) return;

      const vmKey = voicemail.id;

      try {
        if (playingIdRef.current === vmKey && audioRefs.current[vmKey]) {
          audioRefs.current[vmKey].pause();
          setPlayingId(null);
        }

        await deleteVoicemail.mutateAsync({ extension: voicemail.extension, msgId: voicemail.id });
        toast.success('Voicemail deleted');
      } catch (err) {
        toast.error('Failed to delete voicemail. Please try again.');
      }
    },
    [deleteVoicemail, confirm]
  );

  // ============================================================
  // UI Handlers
  // ============================================================

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  }, []);

  const handlePageChange = useCallback(
    (page: number) => {
      pagination.goToPage(page);
    },
    [pagination]
  );

  const handlePageSizeChange = useCallback(
    (size: number) => {
      pagination.setPageSize(size);
    },
    [pagination]
  );

  // ============================================================
  // Render Logic
  // ============================================================

  const showLoading = isLoading && voicemails.length === 0;
  const showContent = !showLoading && voicemails.length > 0;
  const showEmpty =
    !showLoading &&
    !error &&
    voicemails.length === 0 &&
    voicemailData?.extensionConfigured !== false;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[var(--foreground)]">Voicemail</h1>
            <p className="text-[var(--muted-foreground)] mt-1">
              {counts && counts.unread > 0
                ? `${counts.unread} new message${counts.unread > 1 ? 's' : ''}`
                : 'No new messages'}
              {voicemailData?.total !== undefined && (
                <span className="ml-2">({voicemailData.total.toLocaleString()} total)</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectionMode ? (
              <>
                <Button variant="secondary" size="sm" onClick={cancelSelection}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleBatchDelete}
                  disabled={selectedIds.size === 0 || deleteVoicemails.isPending}
                >
                  {deleteVoicemails.isPending ? (
                    <FiLoader className="w-4 h-4 mr-1 animate-spin" aria-hidden="true" />
                  ) : (
                    <FiTrash2 className="w-4 h-4 mr-1" aria-hidden="true" />
                  )}
                  Delete Selected ({selectedIds.size})
                </Button>
              </>
            ) : (
              <>
                {counts && counts.unread > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => markAllAsRead.mutate()}
                    disabled={markAllAsRead.isPending}
                  >
                    {markAllAsRead.isPending ? (
                      <FiLoader className="w-4 h-4 mr-1 animate-spin" aria-hidden="true" />
                    ) : (
                      <FiCheckCircle className="w-4 h-4 mr-1" aria-hidden="true" />
                    )}
                    Mark all read
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => setSelectionMode(true)}>
                  Select
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={handleRefresh}
                  disabled={isFetching}
                  aria-label="Refresh voicemails"
                >
                  <FiRefreshCw
                    className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Extension Not Configured Banner */}
        {voicemailData?.extensionConfigured === false && (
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
                    administrator to set up your extension for voicemail access.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatsCard
            icon={FiVoicemail}
            iconBgClass="bg-blue-100 dark:bg-blue-900"
            iconColorClass="text-blue-600 dark:text-blue-400"
            value={totalCount !== undefined ? totalCount.toLocaleString() : '\u2014'}
            label="Total Messages"
          />
          <StatsCard
            icon={FiMail}
            iconBgClass="bg-orange-100 dark:bg-orange-900"
            iconColorClass="text-orange-600 dark:text-orange-400"
            value={unreadCount !== undefined ? unreadCount.toLocaleString() : '\u2014'}
            label="Unread"
          />
          <StatsCard
            icon={FiInbox}
            iconBgClass="bg-green-100 dark:bg-green-900"
            iconColorClass="text-green-600 dark:text-green-400"
            value={readCount !== undefined ? readCount.toLocaleString() : '\u2014'}
            label="Read"
          />
          <StatsCard
            icon={FiClock}
            iconBgClass="bg-purple-100 dark:bg-purple-900"
            iconColorClass="text-purple-600 dark:text-purple-400"
            value={voicemails.length > 0 ? formatShortDuration(avgDuration) : '\u2014'}
            label="Avg Duration"
          />
        </div>

        {/* Search + Filter Toggle */}
        <div className="flex items-center gap-2">
          <div className="w-full max-w-md">
            <Input
              placeholder="Search voicemails..."
              value={searchQuery}
              onChange={handleSearchChange}
              leftIcon={<FiSearch className="w-4 h-4" aria-hidden="true" />}
              aria-label="Search voicemails by caller"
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
                {[startDate, endDate, folder].filter(Boolean).length}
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
                Folder
              </label>
              <StyledSelect
                value={folder}
                onChange={(v) => setFolder(v as FolderFilter)}
                className="w-auto bg-[var(--background)]"
              >
                <option value="">All Folders</option>
                <option value="INBOX">Inbox</option>
                <option value="Old">Old</option>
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
        {error && voicemails.length === 0 && (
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
                ? 'No voicemails match your filters'
                : 'No voicemail messages'}
            </CardContent>
          </Card>
        )}

        {/* Voicemail List */}
        {showContent && (
          <>
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Messages</CardTitle>
                  {selectionMode && voicemails.length > 0 && (
                    <label className="flex items-center gap-2 text-sm text-[var(--muted-foreground)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === voicemails.length}
                        onChange={toggleSelectAll}
                        className="rounded border-[var(--border)]"
                      />
                      Select All
                    </label>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {groupedVoicemails.map((group) => (
                    <div key={group.label}>
                      <div className="sticky top-0 bg-[var(--card)] py-2 z-10">
                        <span className="text-xs font-semibold text-[var(--muted-foreground)] uppercase tracking-wider">
                          {group.label}
                        </span>
                      </div>
                      <div className="space-y-3">
                        {group.items.map((voicemail) => {
                          const vmKey = voicemail.id;
                          return (
                            <VoicemailCard
                              key={vmKey}
                              voicemail={voicemail}
                              isPlaying={playingId === vmKey}
                              showSeekBar={playingId === vmKey || pausedId === vmKey}
                              isLoading={loadingId === vmKey}
                              isDownloading={downloadingId === voicemail.id}
                              progress={audioProgress[vmKey] || 0}
                              currentTime={currentTime[vmKey] || 0}
                              duration={audioDurations[vmKey] || voicemail.duration || 0}
                              playbackSpeed={playbackSpeed}
                              selectionMode={selectionMode}
                              isSelected={selectedIds.has(voicemail.id)}
                              onToggleSelect={() => toggleSelection(voicemail.id)}
                              onSpeedChange={handleSpeedChange}
                              onTogglePlay={togglePlay}
                              onSeek={(e) => handleSeek(vmKey, e)}
                              onDownload={handleDownload}
                              onDelete={handleDelete}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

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
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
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

// ============================================================
// Sub-components (memoized for performance)
// ============================================================

interface VoicemailCardProps {
  voicemail: Voicemail;
  isPlaying: boolean;
  showSeekBar: boolean;
  isLoading: boolean;
  isDownloading: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  playbackSpeed: number;
  selectionMode: boolean;
  isSelected: boolean;
  onToggleSelect: () => void;
  onSpeedChange: () => void;
  onTogglePlay: (voicemail: Voicemail) => void;
  onSeek: (e: React.MouseEvent<HTMLDivElement>) => void;
  onDownload: (voicemail: Voicemail) => void;
  onDelete: (voicemail: Voicemail) => void;
}

const VoicemailCard = memo(function VoicemailCard({
  voicemail,
  isPlaying,
  showSeekBar,
  isLoading,
  isDownloading,
  progress,
  currentTime,
  duration,
  playbackSpeed,
  selectionMode,
  isSelected,
  onToggleSelect,
  onSpeedChange,
  onTogglePlay,
  onSeek,
  onDownload,
  onDelete,
}: VoicemailCardProps) {
  const handlePlay = useCallback(() => onTogglePlay(voicemail), [onTogglePlay, voicemail]);
  const handleDownload = useCallback(() => onDownload(voicemail), [onDownload, voicemail]);
  const handleDelete = useCallback(() => onDelete(voicemail), [onDelete, voicemail]);

  const isNew = !voicemail.read;

  // SSOT: Use contact lookup store for name resolution
  const apiName = voicemail.callerIdName !== 'Unknown' ? voicemail.callerIdName : undefined;
  const callerDisplay = useContactDisplayName(voicemail.callerIdNum, apiName);

  return (
    <div
      className={`p-4 rounded-xl border transition-all ${
        isSelected
          ? 'border-[var(--primary-600)] bg-[var(--primary-600)] text-white'
          : isNew
            ? 'border-blue-500 bg-gradient-to-r from-blue-500/10 to-blue-600/5 dark:from-blue-500/20 dark:to-blue-600/10'
            : 'border-[var(--border)] hover:border-[var(--primary-300)]'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          {selectionMode && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={onToggleSelect}
              className="rounded border-[var(--border)]"
              aria-label={`Select voicemail from ${callerDisplay}`}
            />
          )}
          <Button
            variant={isPlaying ? 'primary' : 'secondary'}
            size="icon"
            onClick={handlePlay}
            disabled={isLoading}
            aria-label={
              isLoading
                ? `Loading voicemail from ${callerDisplay}`
                : isPlaying
                  ? `Pause voicemail from ${callerDisplay}`
                  : `Play voicemail from ${callerDisplay}`
            }
          >
            {isLoading ? (
              <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <FiPause className="w-4 h-4" aria-hidden="true" />
            ) : (
              <FiPlay className="w-4 h-4" aria-hidden="true" />
            )}
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h4
                className={`font-semibold ${isSelected ? 'text-white' : 'text-[var(--foreground)]'}`}
              >
                {callerDisplay}
              </h4>
              {isNew && (
                <span
                  className={`px-2 py-0.5 text-xs font-medium rounded-full ${isSelected ? 'bg-white/20 text-white' : 'bg-[var(--primary-600)] text-white'}`}
                >
                  New
                </span>
              )}
            </div>
            <div
              className={`flex items-center gap-3 text-sm ${isSelected ? 'text-white/80' : 'text-[var(--muted-foreground)]'}`}
            >
              <span className="flex items-center gap-1">
                <FiPhone className="w-3 h-3" aria-hidden="true" />
                {voicemail.callerIdNum}
              </span>
              <span>{formatShortDuration(voicemail.duration)}</span>
              <span>{formatConversationTime(voicemail.origTime)}</span>
            </div>
          </div>
        </div>
        {!selectionMode && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleDownload}
              disabled={isDownloading}
              aria-label={
                isDownloading
                  ? `Downloading voicemail from ${callerDisplay}`
                  : `Download voicemail from ${callerDisplay}`
              }
            >
              {isDownloading ? (
                <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FiDownload className="w-4 h-4" aria-hidden="true" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleDelete}
              aria-label={`Delete voicemail from ${callerDisplay}`}
            >
              <FiTrash2 className="w-4 h-4 text-[var(--danger)]" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      {/* Seek Bar - visible when playing or paused */}
      {showSeekBar && (
        <div className="mt-3">
          <div
            className="h-2 bg-[var(--muted)] rounded-full overflow-hidden cursor-pointer"
            onClick={onSeek}
            role="slider"
            aria-label="Seek position"
            aria-valuenow={Math.floor(currentTime)}
            aria-valuemin={0}
            aria-valuemax={Math.floor(duration)}
          >
            <div
              className="h-full bg-[var(--primary-600)] rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex justify-between items-center text-xs text-[var(--muted-foreground)] mt-1">
            <span>{formatDuration(Math.floor(currentTime))}</span>
            <button
              onClick={onSpeedChange}
              className="px-2 py-0.5 rounded bg-[var(--muted)] hover:bg-[var(--accent)] text-[var(--muted-foreground)] font-medium transition-colors"
              aria-label={`Playback speed ${playbackSpeed}x`}
            >
              {playbackSpeed}x
            </button>
            <span>{formatDuration(Math.floor(duration))}</span>
          </div>
        </div>
      )}

      {/* Transcription */}
      {voicemail.transcription && (
        <div className="mt-3 p-3 bg-[var(--muted)]/50 rounded-lg">
          <p className="text-sm text-[var(--muted-foreground)] italic">{voicemail.transcription}</p>
        </div>
      )}
    </div>
  );
});
