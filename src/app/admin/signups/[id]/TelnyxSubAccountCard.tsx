'use client';

/**
 * Telnyx Sub-Account card — per-org fraud kill-switch (admin).
 *
 * Shows the org's isolated Telnyx sub-account status and a Disable/Enable
 * button. Disabling blocks THAT org's voice + SMS at Telnyx without touching the
 * mother account or any other customer; the keycard is left in place so calls
 * fail rather than falling back to the shared trunk. Never renders any secret —
 * only the sanitized status the backend returns.
 */

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiShield, FiSlash, FiCheckCircle, FiLoader, FiRefreshCw } from 'react-icons/fi';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@/components/ui';
import { ConfirmModal } from '@/components/ui/Modal';
import {
  superadminApiService,
  type TelnyxSubAccountStatus,
} from '@/lib/api/services/superadmin.service';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-[var(--success)]/15 text-[var(--success)]',
  provisioning: 'bg-yellow-500/15 text-yellow-600',
  disabled: 'bg-[var(--danger)]/15 text-[var(--danger)]',
  failed: 'bg-[var(--danger)]/15 text-[var(--danger)]',
};

export function TelnyxSubAccountCard({ orgId }: { orgId: number }) {
  const queryClient = useQueryClient();
  const [confirmDisable, setConfirmDisable] = useState(false);

  const queryKey = ['superadmin', 'org-telnyx-subaccount', orgId];
  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: () => superadminApiService.getOrgTelnyxSubAccount(orgId),
    staleTime: 30_000,
  });
  const acct = data?.data as TelnyxSubAccountStatus | undefined;

  const disableMutation = useMutation({
    mutationFn: () => superadminApiService.disableOrgTelnyxSubAccount(orgId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      setConfirmDisable(false);
    },
  });

  const enableMutation = useMutation({
    mutationFn: () => superadminApiService.enableOrgTelnyxSubAccount(orgId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const refresh10dlcMutation = useMutation({
    mutationFn: () => superadminApiService.refreshOrgTelnyx10dlc(orgId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });

  const busy = disableMutation.isPending || enableMutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FiShield className="w-4 h-4 text-[var(--primary-600)]" />
          Telnyx Sub-Account
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-[var(--muted-foreground)] text-sm">
            <FiLoader className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : error ? (
          <p className="text-sm text-[var(--danger)]">Failed to load sub-account status.</p>
        ) : !acct?.provisioned ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            No isolated Telnyx sub-account for this org — it uses the shared trunk. Nothing to
            disable.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[var(--muted)]">
                <p className="text-xs text-[var(--muted-foreground)]">Status</p>
                <span
                  className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-medium capitalize ${
                    STATUS_STYLES[acct.status ?? ''] ?? 'bg-[var(--muted)] text-[var(--foreground)]'
                  }`}
                >
                  {acct.status ?? 'unknown'}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[var(--muted)]">
                <p className="text-xs text-[var(--muted-foreground)]">Managed Account ID</p>
                <p className="text-sm font-mono text-[var(--foreground)] mt-1 break-all">
                  {acct.managedAccountId ?? '—'}
                </p>
              </div>
            </div>

            {!acct.hasKeycard && acct.status !== 'disabled' && (
              <p className="text-xs text-[var(--muted-foreground)]">
                Keycard not yet synced — this org still egresses on the shared trunk until
                provisioning completes.
              </p>
            )}

            {/* 10DLC (A2P SMS) registration status */}
            <div className="p-3 rounded-lg border border-[var(--border)]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[var(--muted-foreground)]">10DLC (A2P SMS)</p>
                  {acct.tenDlc.campaignId ? (
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-medium capitalize ${
                        STATUS_STYLES[acct.tenDlc.campaignStatus ?? ''] ??
                        'bg-yellow-500/15 text-yellow-600'
                      }`}
                    >
                      {acct.tenDlc.campaignStatus ?? 'pending'}
                    </span>
                  ) : (
                    <p className="text-sm text-[var(--foreground)] mt-1">
                      Not registered — using the shared platform campaign.
                    </p>
                  )}
                </div>
                {acct.tenDlc.campaignId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => refresh10dlcMutation.mutate()}
                    disabled={refresh10dlcMutation.isPending}
                  >
                    <FiRefreshCw
                      className={`w-4 h-4 ${refresh10dlcMutation.isPending ? 'animate-spin' : ''}`}
                    />
                    {refresh10dlcMutation.isPending ? 'Checking…' : 'Refresh status'}
                  </Button>
                )}
              </div>
              {acct.tenDlc.campaignStatus === 'pending' && (
                <p className="text-xs text-[var(--muted-foreground)] mt-2">
                  Awaiting carrier approval — SMS keeps sending on the shared campaign until this
                  org&apos;s own campaign is approved.
                </p>
              )}
            </div>

            {(disableMutation.error || enableMutation.error) && (
              <p className="text-sm text-[var(--danger)]">Action failed. Please retry.</p>
            )}

            <div className="flex items-center gap-2">
              {acct.status === 'disabled' ? (
                <Button variant="success" onClick={() => enableMutation.mutate()} disabled={busy}>
                  <FiCheckCircle className="w-4 h-4" />
                  {enableMutation.isPending ? 'Enabling…' : 'Enable Customer'}
                </Button>
              ) : (
                <Button variant="danger" onClick={() => setConfirmDisable(true)} disabled={busy}>
                  <FiSlash className="w-4 h-4" />
                  Disable Customer
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>

      <ConfirmModal
        isOpen={confirmDisable}
        onClose={() => setConfirmDisable(false)}
        onConfirm={() => disableMutation.mutate()}
        title="Disable Telnyx Sub-Account"
        message="This immediately blocks this customer's outbound calls and SMS at Telnyx (fraud kill-switch). The mother account and every other customer are unaffected. You can re-enable it at any time."
        confirmText={disableMutation.isPending ? 'Disabling…' : 'Disable Customer'}
        variant="danger"
        loading={disableMutation.isPending}
      />
    </Card>
  );
}
