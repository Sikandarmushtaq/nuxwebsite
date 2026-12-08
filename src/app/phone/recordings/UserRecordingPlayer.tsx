'use client';

/**
 * UserRecordingPlayer (RecordingCard) Component
 *
 * Individual recording card with play/pause, seek bar, download, and delete.
 * Used in the user-facing recordings page.
 *
 * @module app/phone/recordings/UserRecordingPlayer
 */

import React, { memo, useCallback } from 'react';
import { FiPlay, FiPause, FiDownload, FiPhone, FiClock, FiLoader, FiTrash2 } from 'react-icons/fi';
import { Button } from '@/components/ui';
import { useContactDisplayName } from '@/lib/hooks';
import type { Recording } from '@/lib/api';
import { formatConversationTime } from '@/lib/utils/datetime';
import { useAuthStore } from '@/lib/stores';
import { formatPhoneUS } from '@/lib/utils/phone';

const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const formatShortDuration = (seconds: number): string => {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
};

/**
 * Check if a CDR extension value is a valid phone number (not a voicemail pattern or SIP extension).
 * Voicemail patterns like *99114, short SIP extensions like 1122 are filtered out.
 * Only returns true for 10-11 digit phone numbers.
 */
function isValidPhoneExtension(ext: string | undefined): boolean {
  if (!ext) return false;
  const digits = ext.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 11 && !ext.startsWith('*');
}

export interface RecordingCardProps {
  recording: Recording;
  isPlaying: boolean;
  showSeekBar: boolean;
  isLoading: boolean;
  isDownloading: boolean;
  isDeleting: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  playbackSpeed: number;
  canDelete: boolean;
  onSpeedChange: () => void;
  onTogglePlay: (recording: Recording) => void;
  onSeek: (e: React.MouseEvent<HTMLDivElement>) => void;
  onDownload: (recording: Recording) => void;
  onDelete: (recording: Recording) => void;
}

export const RecordingCard = memo(function RecordingCard({
  recording,
  isPlaying,
  showSeekBar,
  isLoading,
  isDownloading,
  isDeleting,
  progress,
  currentTime,
  duration,
  playbackSpeed,
  canDelete,
  onSpeedChange,
  onTogglePlay,
  onSeek,
  onDownload,
  onDelete,
}: RecordingCardProps) {
  const handlePlay = useCallback(() => onTogglePlay(recording), [onTogglePlay, recording]);
  const handleDownload = useCallback(() => onDownload(recording), [onDownload, recording]);
  const handleDelete = useCallback(() => onDelete(recording), [onDelete, recording]);

  const isInbound = recording.direction === 'inbound';
  const otherParty = recording.otherParty;

  // Use contact lookup store for name resolution
  const callerDisplay = useContactDisplayName(otherParty);

  // Show phone badge for multi-number users so they can identify which line the call was on
  // Skip voicemail patterns (*99114), short SIP extensions (1122), etc.
  const user = useAuthStore((s) => s.user);
  const hasMultiplePhones = (user?.phoneNumbers?.length ?? 0) > 1;
  const showPhoneBadge = hasMultiplePhones && isValidPhoneExtension(recording.extension);
  const formattedExtension = showPhoneBadge ? formatPhoneUS(recording.extension) : null;

  return (
    <div className="p-4 rounded-xl border border-[var(--border)] hover:border-[var(--primary-300)] transition-all">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <Button
            variant={isPlaying ? 'primary' : 'secondary'}
            size="icon"
            onClick={handlePlay}
            disabled={isLoading}
            aria-label={
              isLoading
                ? `Loading recording with ${callerDisplay}`
                : isPlaying
                  ? `Pause recording with ${callerDisplay}`
                  : `Play recording with ${callerDisplay}`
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
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-semibold text-[var(--foreground)] truncate">{callerDisplay}</h4>
              <span
                className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                  isInbound
                    ? 'bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400'
                    : 'bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400'
                }`}
              >
                {isInbound ? 'Inbound' : 'Outbound'}
              </span>
              {formattedExtension && (
                <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-violet-50 text-violet-600 dark:bg-violet-900/20 dark:text-violet-400">
                  {formattedExtension}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-[var(--muted-foreground)]">
              <span className="flex items-center gap-1">
                <FiPhone className="w-3 h-3" aria-hidden="true" />
                {formatPhoneUS(otherParty) || otherParty}
              </span>
              <span className="flex items-center gap-1">
                <FiClock className="w-3 h-3" aria-hidden="true" />
                {formatShortDuration(recording.duration)}
              </span>
              <span>{formatConversationTime(new Date(recording.startTime).getTime())}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleDownload}
            disabled={isDownloading}
            aria-label={
              isDownloading
                ? `Downloading recording with ${callerDisplay}`
                : `Download recording with ${callerDisplay}`
            }
          >
            {isDownloading ? (
              <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <FiDownload className="w-4 h-4" aria-hidden="true" />
            )}
          </Button>
          {canDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleDelete}
              disabled={isDeleting}
              className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
              aria-label={`Delete recording with ${callerDisplay}`}
            >
              {isDeleting ? (
                <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FiTrash2 className="w-4 h-4" aria-hidden="true" />
              )}
            </Button>
          )}
        </div>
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
    </div>
  );
});
