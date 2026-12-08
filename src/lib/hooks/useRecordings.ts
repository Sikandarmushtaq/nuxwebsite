'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  recordingsService,
  type Recording,
  type RecordingParams,
  type PaginatedRecordingsResponse,
  type RecordingQuota,
  type OrganizationQuota,
  type OrganizationsWithQuotasResponse,
  type BulkDeleteInput,
  type BulkDownloadPlanInput,
} from '@/lib/api';
// Direct import — `RecordingStats` is re-exported with three different
// shapes across services (recordings, admin, analytics). Importing from
// the source file picks the right one without renaming the others.
import type { RecordingStats } from '@/lib/api/services/recordings.service';
import { REALTIME_QUERY_CONFIG } from '@/lib/constants/query';
import { useAuthStore } from '@/lib/stores';

// Query keys — include activePhone so switching phones triggers fresh fetch
export const recordingsKeys = {
  all: ['recordings'] as const,
  list: () => [...recordingsKeys.all, 'list'] as const,
  listPaginated: (params: RecordingParams, activePhone?: string) =>
    [...recordingsKeys.all, 'list', activePhone ?? '', params] as const,
  stats: (activePhone?: string) => [...recordingsKeys.all, 'stats', activePhone ?? ''] as const,
  quota: (activePhone?: string) => [...recordingsKeys.all, 'quota', activePhone ?? ''] as const,
  orgQuota: () => [...recordingsKeys.all, 'orgQuota'] as const,
  orgsWithQuotas: (params?: { page?: number; limit?: number; search?: string }) =>
    [...recordingsKeys.all, 'orgsWithQuotas', params] as const,
  audio: (recordingId: string) => [...recordingsKeys.all, 'audio', recordingId] as const,
};

/**
 * Hook to fetch recording stats (totals from backend)
 */
export function useMyRecordingStats() {
  const activePhone = useAuthStore((s) => s.user?.senderPhone);
  return useQuery({
    queryKey: recordingsKeys.stats(activePhone),
    queryFn: () => recordingsService.getStats(),
    ...REALTIME_QUERY_CONFIG,
  });
}

/**
 * Hook to fetch recording quota status
 * Returns usage, limit, and status (ok/warning/exceeded)
 * Fails silently - quota is optional, page works without it
 */
export function useRecordingQuota() {
  const activePhone = useAuthStore((s) => s.user?.senderPhone);
  return useQuery({
    queryKey: recordingsKeys.quota(activePhone),
    queryFn: () => recordingsService.getQuota(),
    staleTime: 30 * 1000, // Refresh every 30 seconds
    refetchInterval: 60 * 1000, // Auto-refresh every minute
    retry: false, // Don't retry on failure - quota is optional
  });
}

/**
 * Hook to fetch recordings with pagination
 * Uses real-time config - data updated via WebSocket events
 */
export function useRecordingsPaginated(params: RecordingParams = {}) {
  const activePhone = useAuthStore((s) => s.user?.senderPhone);
  return useQuery({
    queryKey: recordingsKeys.listPaginated(params, activePhone),
    queryFn: () => recordingsService.getRecordingsPaginated(params),
    ...REALTIME_QUERY_CONFIG,
  });
}

/**
 * Hook to fetch recordings with optional params
 * Supports page, limit, search, direction, etc.
 */
export function useRecordings(params: RecordingParams = {}) {
  const activePhone = useAuthStore((s) => s.user?.senderPhone);
  return useQuery({
    queryKey: recordingsKeys.listPaginated(params, activePhone),
    queryFn: () => recordingsService.getRecordingsPaginated(params),
    ...REALTIME_QUERY_CONFIG,
  });
}

/**
 * Hook to get recording audio URL (cached blob URLs)
 */
export function useRecordingAudio(recordingId: string, enabled = false) {
  return useQuery({
    queryKey: recordingsKeys.audio(recordingId),
    queryFn: async () => {
      const blob = await recordingsService.getAudio(recordingId);
      return URL.createObjectURL(blob);
    },
    enabled,
    staleTime: Infinity, // Audio blobs never become stale
    gcTime: 60 * 60 * 1000, // Keep audio in cache for 1 hour
  });
}

/**
 * Hook to delete a recording
 * Handles both legacy Recording[] and new PaginatedRecordingsResponse formats
 */
export function useDeleteRecording() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (recordingId: string) => recordingsService.deleteRecording(recordingId),
    onMutate: async (recordingId) => {
      // Cancel any outgoing refetches
      await queryClient.cancelQueries({ queryKey: recordingsKeys.all });

      // Snapshot for rollback
      const previousData = queryClient.getQueriesData({
        queryKey: recordingsKeys.all,
      });

      // Optimistically update paginated recording lists
      queryClient.setQueriesData<PaginatedRecordingsResponse>(
        { queryKey: recordingsKeys.all },
        (old) => {
          if (!old) return old;
          // Handle paginated response format
          if ('recordings' in old && Array.isArray(old.recordings)) {
            return {
              ...old,
              recordings: old.recordings.filter(
                (r) => r.id !== recordingId && r.filename !== recordingId
              ),
              total: Math.max(0, old.total - 1),
            };
          }
          return old;
        }
      );

      return { previousData };
    },
    onError: (_err, _id, context) => {
      // Rollback on error
      context?.previousData?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: recordingsKeys.all });
    },
  });
}

/**
 * Bulk delete — supports both `ids` mode (explicit selection) and `filter`
 * mode (delete-all-matching-filter).
 *
 * Optimistic UI: the moment the user confirms, the deleted recordings
 * disappear from the list, the "Total Recordings" stat drops, and the
 * quota gauge ticks down — all without waiting for the server. On any
 * error, we restore the previous cache snapshot. On success, `onSettled`
 * reconciles by refetching authoritative state (catches the filter-mode
 * `truncated` case where 5000+ matches existed and the server only got
 * to the first 5000).
 *
 * Pattern: standard React Query optimistic-update with rollback. Same
 * shape as Linear / Slack / Gmail mass-delete UX — feels instant.
 */
export function useBulkDeleteRecordings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BulkDeleteInput) => recordingsService.bulkDelete(input),
    onMutate: async (input: BulkDeleteInput) => {
      // Stop in-flight refetches from racing the optimistic state
      await queryClient.cancelQueries({ queryKey: recordingsKeys.all });

      // Snapshot for rollback
      const previousData = queryClient.getQueriesData({ queryKey: recordingsKeys.all });

      // Stats/quota delta we'll apply to the cards below the search bar.
      // Computed differently per mode — see each branch.
      let deltaCount = 0;
      let deltaInbound = 0;
      let deltaOutbound = 0;
      let deltaDurationSec = 0;

      if (input.mode === 'ids') {
        // Explicit selection: walk every cached list, find rows being
        // deleted, sum their direction + duration so we can apply
        // exact deltas to stats and quota. Then drop the rows from
        // each cache page. Using the same "remaining" Set per page
        // means a recording appearing in two cached pages doesn't
        // double-count.
        const idsToDelete = new Set(input.ids);
        const accountedFor = new Set<string>();

        queryClient.setQueriesData<PaginatedRecordingsResponse>(
          { queryKey: recordingsKeys.list(), exact: false },
          (old) => {
            if (!old || !Array.isArray(old.recordings)) return old;
            const remaining: Recording[] = [];
            for (const rec of old.recordings) {
              if (idsToDelete.has(rec.id)) {
                if (!accountedFor.has(rec.id)) {
                  accountedFor.add(rec.id);
                  deltaCount += 1;
                  if (rec.direction === 'inbound') deltaInbound += 1;
                  else if (rec.direction === 'outbound') deltaOutbound += 1;
                  deltaDurationSec += rec.duration ?? 0;
                }
              } else {
                remaining.push(rec);
              }
            }
            const removedFromThisPage = old.recordings.length - remaining.length;
            return {
              ...old,
              recordings: remaining,
              total: Math.max(0, (old.total ?? 0) - removedFromThisPage),
            };
          }
        );
      } else {
        // filter mode (delete-all-matching-filter): we don't have the
        // exact IDs client-side, so wipe every cached list. Read total
        // from any one of them to drive the stats/quota delta — that's
        // the closest approximation we have without a separate server
        // call. Server caps at FILTER_DELETE_HARD_CAP=5000; if more
        // matched, the response will set `truncated: true` and
        // onSettled's refetch will reconcile.
        const cachedLists = queryClient.getQueriesData<PaginatedRecordingsResponse>({
          queryKey: recordingsKeys.list(),
          exact: false,
        });
        deltaCount = cachedLists[0]?.[1]?.total ?? 0;
        // Best-effort duration delta: sum of durations on the visible page
        // (only one page is loaded at a time). Better than nothing; the
        // refetch in onSettled corrects any drift.
        deltaDurationSec = (cachedLists[0]?.[1]?.recordings ?? []).reduce(
          (sum, r) => sum + (r.duration ?? 0),
          0
        );

        queryClient.setQueriesData<PaginatedRecordingsResponse>(
          { queryKey: recordingsKeys.list(), exact: false },
          (old) => {
            if (!old || !Array.isArray(old.recordings)) return old;
            return { ...old, recordings: [], total: 0 };
          }
        );
      }

      // Stats card optimistic decrement
      if (deltaCount > 0) {
        queryClient.setQueriesData<RecordingStats>(
          { queryKey: recordingsKeys.stats(), exact: false },
          (old) => {
            if (!old) return old;
            return {
              ...old,
              total: Math.max(0, (old.total ?? 0) - deltaCount),
              inbound: Math.max(0, (old.inbound ?? 0) - deltaInbound),
              outbound: Math.max(0, (old.outbound ?? 0) - deltaOutbound),
              totalDuration: Math.max(0, (old.totalDuration ?? 0) - deltaDurationSec),
            };
          }
        );
      }

      // Quota gauge optimistic tick-down
      if (deltaDurationSec > 0) {
        queryClient.setQueriesData<RecordingQuota>(
          { queryKey: recordingsKeys.quota(), exact: false },
          (old) => {
            if (!old) return old;
            const newUsedSec = Math.max(0, (old.usedSeconds ?? 0) - deltaDurationSec);
            const limit = old.limitSeconds || 1;
            const newPercent = Math.min(100, (newUsedSec / limit) * 100);
            return {
              ...old,
              usedSeconds: newUsedSec,
              usedHours: newUsedSec / 3600,
              percentUsed: newPercent,
              remainingSeconds: Math.max(0, (old.limitSeconds ?? 0) - newUsedSec),
              remainingHours: Math.max(0, (old.limitSeconds ?? 0) - newUsedSec) / 3600,
              status:
                newPercent >= 100
                  ? 'exceeded'
                  : newPercent >= 80
                    ? 'warning'
                    : (old.status ?? 'ok'),
              canRecord: newPercent < 100,
            };
          }
        );
      }

      return { previousData };
    },
    onError: (_err, _input, context) => {
      // Roll every snapshotted query back. The snapshot was taken
      // before any optimistic write, so this restores list + stats +
      // quota in lockstep.
      context?.previousData?.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data);
      });
    },
    onSettled: () => {
      // Reconcile with server (catches truncated filter-mode deletes
      // and any drift from the optimistic delta approximations above)
      queryClient.invalidateQueries({ queryKey: recordingsKeys.all });
    },
  });
}

/**
 * Compute a chunked-download plan for the user's confirmation modal.
 *
 * Returns the total count + suggested batch breakdown so the UI can
 * render "X recordings will download as Y ZIPs". This is a server query
 * (the user's filter must be re-run server-side for accuracy + org
 * scoping), not a local computation.
 */
export function useBulkDownloadPlan() {
  return useMutation({
    mutationFn: (input: BulkDownloadPlanInput) => recordingsService.bulkDownloadPlan(input),
  });
}

// ============================================================
// Organization Quota Hooks
// ============================================================

/**
 * Hook to fetch organization recording quota (for managers)
 * Returns the quota status for the current user's organization
 */
export function useOrganizationQuota() {
  return useQuery({
    queryKey: recordingsKeys.orgQuota(),
    queryFn: () => recordingsService.getOrganizationQuota(),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
    retry: false,
  });
}

/**
 * Hook to fetch all organizations with their quota status (admin only)
 */
export function useOrganizationsWithQuotas(params?: {
  page?: number;
  limit?: number;
  search?: string;
}) {
  return useQuery({
    queryKey: recordingsKeys.orgsWithQuotas(params),
    queryFn: () => recordingsService.getOrganizationsWithQuotas(params),
    staleTime: 30 * 1000,
  });
}

/**
 * Hook to update organization recording quota limit (admin only)
 */
export function useUpdateOrganizationQuota() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ organizationId, limitGB }: { organizationId: number; limitGB: number }) =>
      recordingsService.updateOrganizationQuota(organizationId, limitGB),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: recordingsKeys.orgsWithQuotas() });
    },
  });
}
