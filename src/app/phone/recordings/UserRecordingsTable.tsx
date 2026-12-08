'use client';

/**
 * UserRecordingsTable Component
 *
 * Grouped recordings list with date headers, bulk selection,
 * and individual RecordingCard rendering.
 *
 * @module app/phone/recordings/UserRecordingsTable
 */

import React, { memo } from 'react';
import {
  FiAlertCircle,
  FiAlertTriangle,
  FiCheckSquare,
  FiSquare,
  FiDownload,
  FiTrash2,
  FiLoader,
} from 'react-icons/fi';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@/components/ui';
import type { Recording } from '@/lib/api';
import { RecordingCard } from './UserRecordingPlayer';

const formatGB = (gb: number): string => {
  if (gb < 1) return `${Math.round(gb * 1000)}MB`;
  return `${gb.toFixed(1)}GB`;
};

// ============================================================
// Quota Progress Bar
// ============================================================

interface QuotaProgressProps {
  usedGB: number;
  limitGB: number;
  percentUsed: number;
  status: 'ok' | 'warning' | 'exceeded' | 'no_organization';
  canRecord: boolean;
  hasOrganization?: boolean;
}

export const QuotaProgress = memo(function QuotaProgress({
  usedGB,
  limitGB,
  percentUsed,
  status,
  canRecord,
  hasOrganization = true,
}: QuotaProgressProps) {
  // Show special message for users not in an organization
  if (status === 'no_organization' || !hasOrganization) {
    return (
      <div className="mb-6 p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50">
        <div className="flex items-start gap-3">
          <FiAlertCircle className="w-5 h-5 text-gray-500 dark:text-gray-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-gray-800 dark:text-gray-200">
              Recording Not Available
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              You are not assigned to an organization. Contact your administrator to be added to an
              organization to enable call recording.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const getProgressColor = () => {
    switch (status) {
      case 'exceeded':
        return 'bg-red-500';
      case 'warning':
        return 'bg-amber-500';
      default:
        return 'bg-green-500';
    }
  };

  return (
    <div className="mb-6 p-4 rounded-lg border border-[var(--border)] bg-[var(--card)]">
      <div className="flex justify-between text-sm mb-2">
        <span className="text-[var(--muted-foreground)]">Storage Used</span>
        <span className="font-medium text-[var(--foreground)]">
          {formatGB(usedGB)} / {formatGB(limitGB)}
        </span>
      </div>
      <div className="h-3 bg-[var(--muted)] rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${getProgressColor()}`}
          style={{ width: `${Math.min(percentUsed, 100)}%` }}
        />
      </div>
      <div className="mt-1 text-xs text-[var(--muted-foreground)]">
        {percentUsed.toFixed(1)}% used
      </div>

      {status === 'exceeded' && (
        <div className="mt-3 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
          <div className="flex items-start gap-2">
            <FiAlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-800 dark:text-red-200">Storage Full!</p>
              <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                Download and delete recordings to free space. New calls will not be recorded until
                space is available.
              </p>
            </div>
          </div>
        </div>
      )}

      {status === 'warning' && (
        <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
          <div className="flex items-start gap-2">
            <FiAlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-800 dark:text-amber-200">Running Low!</p>
              <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                You&apos;ve used {percentUsed.toFixed(0)}% of your storage. Consider downloading old
                recordings.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

// ============================================================
// Bulk Actions Bar
// ============================================================

interface BulkActionsBarProps {
  recordings: Recording[];
  selectedIds: Set<string>;
  /** Total recordings matching the current filter (across all pages). */
  totalMatchingFilter: number;
  /**
   * `true` when the user has clicked the "Select all N matching filter"
   * banner — actions then operate on the entire filtered set, not just
   * `selectedIds`.
   */
  isSelectAllMatchingFilter: boolean;
  /** True iff the user has any active filter (date range, direction, search). */
  hasActiveScope: boolean;
  isDownloading: boolean;
  isDeleting: boolean;
  /**
   * Optional progress text shown on the action button during a chunked
   * download — e.g. "Part 2 of 5".
   */
  downloadProgressLabel?: string | null;
  onToggleSelectAll: () => void;
  onSelectAllMatchingFilter: () => void;
  onClearSelection: () => void;
  onBulkDownload: () => void;
  onBulkDelete: () => void;
}

export function UserBulkActionsBar({
  recordings,
  selectedIds,
  totalMatchingFilter,
  isSelectAllMatchingFilter,
  hasActiveScope,
  isDownloading,
  isDeleting,
  downloadProgressLabel,
  onToggleSelectAll,
  onSelectAllMatchingFilter,
  onClearSelection,
  onBulkDownload,
  onBulkDelete,
}: BulkActionsBarProps) {
  const allOnPageSelected = recordings.length > 0 && recordings.every((r) => selectedIds.has(r.id));

  // Show the contextual "select all matching filter" banner when:
  //  (a) every visible row is selected, AND
  //  (b) there are more matching rows than the current page shows.
  // Pattern: Gmail / Linear / Slack — once a user opts into all-on-page,
  // surface the option to extend selection across pagination.
  const showSelectAllBanner =
    !isSelectAllMatchingFilter && allOnPageSelected && totalMatchingFilter > recordings.length;

  // Effective selection count for action labels — virtual when "all matching"
  // is active, real Set size otherwise.
  const effectiveCount = isSelectAllMatchingFilter ? totalMatchingFilter : selectedIds.size;

  return (
    <div className="space-y-2 mb-4">
      <div className="flex items-center justify-between p-3 bg-[var(--muted)] rounded-lg">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleSelectAll}
            className="flex items-center gap-2"
            disabled={isSelectAllMatchingFilter}
          >
            {allOnPageSelected || isSelectAllMatchingFilter ? (
              <FiCheckSquare className="w-4 h-4" />
            ) : (
              <FiSquare className="w-4 h-4" />
            )}
            {effectiveCount > 0 ? `${effectiveCount} selected` : 'Select all'}
          </Button>
          {isSelectAllMatchingFilter && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearSelection}
              className="text-[var(--muted-foreground)]"
            >
              Clear
            </Button>
          )}
        </div>
        {effectiveCount > 0 && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onBulkDownload} disabled={isDownloading}>
              {isDownloading ? (
                <FiLoader className="w-4 h-4 animate-spin mr-2" />
              ) : (
                <FiDownload className="w-4 h-4 mr-2" />
              )}
              {isDownloading
                ? // Two states share this label:
                  //   - "Part N of M" (filter-mode multi-batch progress)
                  //   - "Preparing..." or null (single-batch fetch in flight)
                  // The button stays disabled across both — re-enables only
                  // after the actual download is visible to the user.
                  downloadProgressLabel?.startsWith('Part')
                  ? `Downloading... ${downloadProgressLabel}`
                  : 'Downloading...'
                : isSelectAllMatchingFilter
                  ? `Download all ${totalMatchingFilter}`
                  : 'Download ZIP'}
            </Button>
            <Button variant="danger" size="sm" onClick={onBulkDelete} disabled={isDeleting}>
              <FiTrash2 className="w-4 h-4 mr-2" />
              {isSelectAllMatchingFilter ? `Delete all ${totalMatchingFilter}` : 'Delete Selected'}
            </Button>
          </div>
        )}
      </div>

      {/* Contextual "select all matching filter" banner — Gmail/Linear pattern */}
      {showSelectAllBanner && (
        <div
          className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[var(--primary-200)] bg-[var(--primary-50)] dark:bg-[var(--primary-900)]/20 dark:border-[var(--primary-800)] text-sm"
          role="region"
          aria-label="Selection scope"
        >
          <span>
            All {recordings.length} on this page are selected.{' '}
            <button
              type="button"
              onClick={onSelectAllMatchingFilter}
              className="font-semibold text-[var(--primary-700)] dark:text-[var(--primary-300)] hover:underline"
            >
              {hasActiveScope
                ? `Select all ${totalMatchingFilter} recordings matching your filter`
                : `Select all ${totalMatchingFilter} recordings`}
            </button>
          </span>
        </div>
      )}

      {/* "All N selected" confirmation banner */}
      {isSelectAllMatchingFilter && (
        <div
          className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-[var(--primary-200)] bg-[var(--primary-50)] dark:bg-[var(--primary-900)]/20 dark:border-[var(--primary-800)] text-sm"
          role="status"
        >
          <span>
            <strong>{totalMatchingFilter}</strong>{' '}
            {hasActiveScope ? 'recordings matching your filter are' : 'recordings are'} selected.
          </span>
          <button
            type="button"
            onClick={onClearSelection}
            className="font-semibold text-[var(--primary-700)] dark:text-[var(--primary-300)] hover:underline"
          >
            Clear selection
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Grouped Recordings List
// ============================================================

interface GroupedRecording {
  label: string;
  items: Recording[];
}

interface UserRecordingsListProps {
  groupedRecordings: GroupedRecording[];
  canDelete: boolean;
  selectionMode: boolean;
  selectedIds: Set<string>;
  playingId: string | null;
  pausedId: string | null;
  loadingId: string | null;
  downloadingId: string | null;
  deletingId: string | null;
  deletingVariables: string | undefined;
  audioProgress: Record<string, number>;
  currentTime: Record<string, number>;
  audioDurations: Record<string, number>;
  playbackSpeed: number;
  onSpeedChange: () => void;
  onTogglePlay: (recording: Recording) => void;
  onSeek: (recKey: string, e: React.MouseEvent<HTMLDivElement>) => void;
  onDownload: (recording: Recording) => void;
  onDelete: (recording: Recording) => void;
  onToggleSelection: (id: string) => void;
}

export function UserRecordingsList({
  groupedRecordings,
  canDelete,
  selectionMode,
  selectedIds,
  playingId,
  pausedId,
  loadingId,
  downloadingId,
  deletingId,
  deletingVariables,
  audioProgress,
  currentTime,
  audioDurations,
  playbackSpeed,
  onSpeedChange,
  onTogglePlay,
  onSeek,
  onDownload,
  onDelete,
  onToggleSelection,
}: UserRecordingsListProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recordings</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {groupedRecordings.map((group) => (
            <div key={group.label}>
              <div className="sticky top-0 bg-[var(--card)] py-2 z-10">
                <span className="text-xs font-semibold text-[var(--muted-foreground)] uppercase tracking-wider">
                  {group.label}
                </span>
              </div>
              <div className="space-y-3">
                {group.items.map((recording) => {
                  const recKey = recording.id;
                  return (
                    <div key={recKey} className="flex items-start gap-3">
                      {/* Checkbox — only in selection mode (keeps rows uncluttered) */}
                      {canDelete && selectionMode && (
                        <button
                          onClick={() => onToggleSelection(recKey)}
                          className="mt-4 p-1 hover:bg-[var(--muted)] rounded flex-shrink-0"
                        >
                          {selectedIds.has(recKey) ? (
                            <FiCheckSquare className="w-5 h-5 text-[var(--primary)]" />
                          ) : (
                            <FiSquare className="w-5 h-5 text-[var(--muted-foreground)]" />
                          )}
                        </button>
                      )}
                      <div className="flex-1">
                        <RecordingCard
                          recording={recording}
                          isPlaying={playingId === recKey}
                          showSeekBar={playingId === recKey || pausedId === recKey}
                          isLoading={loadingId === recKey}
                          isDownloading={downloadingId === recording.id}
                          isDeleting={deletingId !== null && deletingVariables === recording.id}
                          progress={audioProgress[recKey] || 0}
                          currentTime={currentTime[recKey] || 0}
                          duration={audioDurations[recKey] || recording.duration || 0}
                          playbackSpeed={playbackSpeed}
                          canDelete={canDelete}
                          onSpeedChange={onSpeedChange}
                          onTogglePlay={onTogglePlay}
                          onSeek={(e) => onSeek(recKey, e)}
                          onDownload={onDownload}
                          onDelete={onDelete}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
