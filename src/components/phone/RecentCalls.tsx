'use client';

import React, { memo } from 'react';
import { motion } from 'framer-motion';
import { FiPhone, FiClock, FiRefreshCw } from 'react-icons/fi';
import { Card, CardContent, Button } from '@/components/ui';
import { useContactDisplayName } from '@/lib/hooks';
import { formatRelativeTime } from '@/lib/utils/datetime';
import type { Call } from '@/lib/api';

interface RecentCallsProps {
  calls: Call[];
  isLoading: boolean;
  error: Error | null;
  isRegistered: boolean;
  onRefresh: () => void;
  onCallFromHistory: (call: Call) => void;
}

interface RecentCallItemProps {
  call: Call;
  isRegistered: boolean;
  onCallFromHistory: (call: Call) => void;
}

const RecentCallItem = memo(function RecentCallItem({
  call,
  isRegistered,
  onCallFromHistory,
}: RecentCallItemProps) {
  const isDnd = call.status === 'dnd';
  const isBlocked = call.status === 'blocked';
  const isNoAnswer = call.status === 'no-answer';
  const isMissed =
    call.status === 'missed' ||
    (!call.answerTime && call.duration === 0 && call.direction === 'inbound');
  const isUnanswered = isMissed || isNoAnswer;
  const displayNumber = call.direction === 'inbound' ? call.caller : call.callee;

  const displayName = useContactDisplayName(displayNumber, call.contactName);
  const hasContactName = displayName !== displayNumber;

  // Status label and color
  const statusInfo = isBlocked
    ? { label: 'Blocked', color: 'text-red-600 dark:text-red-400' }
    : isDnd
      ? { label: 'DND', color: 'text-purple-600 dark:text-purple-400' }
      : isMissed
        ? { label: 'Missed', color: 'text-red-500' }
        : isNoAnswer
          ? { label: 'No Answer', color: 'text-red-500' }
          : null;

  return (
    <button
      onClick={() => onCallFromHistory(call)}
      disabled={!isRegistered}
      className="w-full px-3 py-2 rounded-lg hover:bg-[var(--muted)] transition-colors text-left disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <div className="flex items-center gap-2.5">
        {/* Direction icon — compact */}
        <div
          className={`p-1.5 rounded-full flex-shrink-0 ${
            isBlocked || isUnanswered
              ? 'bg-red-100 dark:bg-red-900/50'
              : isDnd
                ? 'bg-purple-100 dark:bg-purple-900/50'
                : call.direction === 'inbound'
                  ? 'bg-green-100 dark:bg-green-900/50'
                  : 'bg-blue-100 dark:bg-blue-900/50'
          }`}
        >
          <FiPhone
            className={`w-3 h-3 ${
              isBlocked || isUnanswered
                ? 'text-red-600 dark:text-red-400'
                : isDnd
                  ? 'text-purple-600 dark:text-purple-400'
                  : call.direction === 'inbound'
                    ? 'text-green-600 dark:text-green-400 rotate-[135deg]'
                    : 'text-blue-600 dark:text-blue-400 rotate-[-45deg]'
            }`}
          />
        </div>

        {/* Name + number */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-[var(--foreground)] truncate">{displayName}</p>
          {hasContactName && (
            <p className="text-xs text-[var(--muted-foreground)] truncate">{displayNumber}</p>
          )}
        </div>

        {/* Time + status */}
        <div className="text-right flex-shrink-0">
          <p className="text-xs text-[var(--muted-foreground)]">
            {formatRelativeTime(call.startTime)}
          </p>
          {statusInfo && (
            <p className={`text-xs font-medium ${statusInfo.color}`}>{statusInfo.label}</p>
          )}
        </div>
      </div>
    </button>
  );
});

/**
 * Recent Calls — compact list, max 5 items, no scrolling
 */
export function RecentCalls({
  calls,
  isLoading,
  error,
  isRegistered,
  onRefresh,
  onCallFromHistory,
}: RecentCallsProps) {
  return (
    <Card className="h-full">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-[var(--foreground)] flex items-center gap-1.5">
            <FiClock className="w-3.5 h-3.5" />
            Recent Calls
          </h3>
          <Button variant="ghost" size="icon-sm" onClick={onRefresh} disabled={isLoading}>
            <FiRefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        {error && calls.length === 0 && (
          <div className="text-center py-4 text-[var(--danger)] text-sm">{error.message}</div>
        )}

        {isLoading && calls.length === 0 && (
          <div className="text-center py-6">
            <div className="animate-spin rounded-full h-6 w-6 border-2 border-[var(--primary-600)] border-t-transparent mx-auto" />
          </div>
        )}

        {!isLoading && calls.length === 0 && !error && (
          <div className="text-center py-6 text-sm text-[var(--muted-foreground)]">
            No recent calls
          </div>
        )}

        {calls.length > 0 && (
          <motion.div
            className="space-y-0.5"
            key={calls.map((c) => c.id).join(',')}
            initial="hidden"
            animate="visible"
            variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.06 } } }}
          >
            {calls.slice(0, 8).map((call) => (
              <motion.div
                key={call.id}
                variants={{
                  hidden: { opacity: 0, x: -15 },
                  visible: {
                    opacity: 1,
                    x: 0,
                    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
                  },
                }}
              >
                <RecentCallItem
                  call={call}
                  isRegistered={isRegistered}
                  onCallFromHistory={onCallFromHistory}
                />
              </motion.div>
            ))}
          </motion.div>
        )}
      </CardContent>
    </Card>
  );
}
