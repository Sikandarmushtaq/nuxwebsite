'use client';

/**
 * WhatsApp Quick Connect — the "just enter your number" path (Model B).
 *
 * The client's number is provisioned under OUR platform WhatsApp account:
 * they type the number + business display name, receive an SMS/voice code,
 * type the code — done. No Meta/Facebook login at any point.
 *
 * Three-step wizard: Number → Code → Connected. Self-hides when the
 * platform credentials aren't configured server-side. Existing platform
 * numbers render underneath with their state (pending code / active /
 * name-review) so an interrupted wizard can be resumed.
 *
 * @module components/whatsapp/OrgWaQuickConnect
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FaWhatsapp } from 'react-icons/fa';
import { FiCheckCircle, FiClock, FiZap } from 'react-icons/fi';
import { Card, CardContent, Button, Input } from '@/components/ui';
import {
  getQuickConnectConfig,
  listQuickConnectNumbers,
  quickConnectProvision,
  quickConnectVerify,
  quickConnectResend,
  type QuickConnectNumber,
} from '@/lib/api/services/whatsapp-org.api';
import { formatPhoneDisplay } from '@/lib/utils/phone';
import { useToast } from '@/lib/stores/toast';

const RESEND_COOLDOWN_S = 30;

type WizardStep = 'idle' | 'form' | 'code' | 'done';

function StateBadge({ number }: { number: QuickConnectNumber }) {
  if (number.provisionState === 'active') {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400">
        <FiCheckCircle className="w-3 h-3" /> Connected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
      <FiClock className="w-3 h-3" /> Awaiting code
    </span>
  );
}

export function OrgWaQuickConnect({ onConnected }: { onConnected?: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<WizardStep>('idle');
  const [phone, setPhone] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [codeMethod, setCodeMethod] = useState<'SMS' | 'VOICE'>('SMS');
  const [code, setCode] = useState('');
  const [numberId, setNumberId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  // Self-hide when the platform WABA isn't configured server-side.
  const { data: config } = useQuery({
    queryKey: ['wa-quick-connect', 'config'],
    queryFn: getQuickConnectConfig,
    staleTime: 5 * 60 * 1000,
  });

  const { data: numbers = [] } = useQuery({
    queryKey: ['wa-quick-connect', 'numbers'],
    queryFn: listQuickConnectNumbers,
    enabled: Boolean(config?.enabled),
    staleTime: 30 * 1000,
  });

  // Resend cooldown ticker (only runs while the code step is open).
  useEffect(() => {
    if (step !== 'code' || resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, resendIn]);

  const refreshNumbers = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['wa-quick-connect', 'numbers'] });
  }, [queryClient]);

  const handleProvision = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await quickConnectProvision({ phone, displayName, codeMethod });
      setNumberId(result.id);
      setStep('code');
      setResendIn(RESEND_COOLDOWN_S);
      refreshNumbers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start verification');
    } finally {
      setBusy(false);
    }
  }, [phone, displayName, codeMethod, refreshNumbers]);

  const handleVerify = useCallback(async () => {
    if (!numberId) return;
    setBusy(true);
    setError(null);
    try {
      await quickConnectVerify(numberId, code);
      setStep('done');
      refreshNumbers();
      toast.success('WhatsApp number connected');
      onConnected?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  }, [numberId, code, refreshNumbers, toast, onConnected]);

  const handleResend = useCallback(
    async (method: 'SMS' | 'VOICE') => {
      if (!numberId || resendIn > 0) return;
      setBusy(true);
      setError(null);
      try {
        await quickConnectResend(numberId, method);
        setCodeMethod(method);
        setResendIn(RESEND_COOLDOWN_S);
        toast.success(method === 'SMS' ? 'Code re-sent by SMS' : 'You will receive a call');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not resend the code');
      } finally {
        setBusy(false);
      }
    },
    [numberId, resendIn, toast]
  );

  // Resume an interrupted wizard from an existing pending number.
  const handleResume = useCallback((number: QuickConnectNumber) => {
    setNumberId(number.id);
    setPhone(number.displayPhone);
    setDisplayName(number.verifiedName || '');
    setCode('');
    setError(null);
    setStep('code');
    setResendIn(0);
  }, []);

  if (!config?.enabled) return null;

  return (
    <Card className="border-[var(--primary-400)]/40">
      <CardContent className="p-4 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/40 flex items-center justify-center flex-shrink-0">
              <FaWhatsapp className="w-5 h-5 text-green-600 dark:text-green-400" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-[var(--foreground)] flex items-center gap-1.5">
                Quick connect
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-[var(--primary-100)] dark:bg-[var(--primary-900)]/50 text-[var(--primary-600)]">
                  Recommended
                </span>
              </p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Enter your number, type the code we send you — done. No Facebook login.
              </p>
            </div>
          </div>
          {step === 'idle' && (
            <Button
              size="sm"
              onClick={() => {
                setStep('form');
                setError(null);
              }}
            >
              <FiZap className="w-4 h-4 mr-1" /> Connect a number
            </Button>
          )}
        </div>

        {/* Step 1: number + display name */}
        {step === 'form' && (
          <div className="space-y-3">
            <Input
              label="WhatsApp number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="12164281997 (with country code)"
              hint="The number must NOT be active on the WhatsApp app. If it is, delete the account in the app first (Settings → Account → Delete account)."
            />
            <Input
              label="Business display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Sufi Travel"
              hint="Shown to your customers on WhatsApp. Meta reviews this name."
            />
            <div className="flex items-center gap-2 text-sm">
              <span className="text-[var(--muted-foreground)]">Send code by</span>
              {(['SMS', 'VOICE'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCodeMethod(m)}
                  className={`px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
                    codeMethod === m
                      ? 'border-[var(--primary-600)] bg-[var(--primary-100)] dark:bg-[var(--primary-900)]/50 text-[var(--primary-600)]'
                      : 'border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {m === 'SMS' ? 'Text message' : 'Voice call'}
                </button>
              ))}
            </div>
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex gap-2">
              <Button
                onClick={handleProvision}
                disabled={
                  busy || phone.replace(/\D/g, '').length < 10 || displayName.trim().length < 3
                }
              >
                {busy ? 'Sending code…' : 'Send verification code'}
              </Button>
              <Button variant="ghost" onClick={() => setStep('idle')} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: the code */}
        {step === 'code' && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--foreground)]">
              We sent a 6-digit code to{' '}
              <span className="font-medium">{formatPhoneDisplay(phone)}</span>
              {codeMethod === 'VOICE' ? ' by voice call' : ' by SMS'}.
            </p>
            <Input
              label="Verification code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              inputMode="numeric"
              autoFocus
            />
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
            <div className="flex items-center gap-2 flex-wrap">
              <Button onClick={handleVerify} disabled={busy || code.length !== 6}>
                {busy ? 'Verifying…' : 'Verify & connect'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleResend('SMS')}
                disabled={busy || resendIn > 0}
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend SMS'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleResend('VOICE')}
                disabled={busy || resendIn > 0}
              >
                Call me instead
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setStep('idle')} disabled={busy}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: connected */}
        {step === 'done' && (
          <div className="flex items-start gap-3 rounded-lg bg-green-50 dark:bg-green-900/20 p-3">
            <FiCheckCircle className="w-5 h-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-green-700 dark:text-green-400">
                {formatPhoneDisplay(phone)} is connected
              </p>
              <p className="text-[var(--muted-foreground)] mt-0.5">
                Assign it to a team member on the Numbers page to start messaging. Your display name
                is under Meta review — messaging works meanwhile.
              </p>
            </div>
          </div>
        )}

        {/* Existing platform numbers (resume / status) */}
        {numbers.length > 0 && step !== 'code' && (
          <div className="space-y-1.5 pt-1 border-t border-[var(--border)]">
            {numbers.map((n) => (
              <div key={n.id} className="flex items-center justify-between gap-2 px-1 py-1.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--foreground)] truncate">
                    {formatPhoneDisplay(n.displayPhone)}
                    {n.verifiedName ? ` — ${n.verifiedName}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StateBadge number={n} />
                  {n.provisionState !== 'active' && (
                    <Button size="sm" variant="ghost" onClick={() => handleResume(n)}>
                      Enter code
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default OrgWaQuickConnect;
