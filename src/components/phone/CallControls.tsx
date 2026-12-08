'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiMic,
  FiMicOff,
  FiPause,
  FiPlay,
  FiPhoneForwarded,
  FiPhoneOff,
  FiDisc,
  FiUsers,
  FiArrowRight,
  FiArrowLeft,
  FiX,
  FiCheck,
  FiDownload,
  FiGrid,
  FiChevronDown,
  FiUserPlus,
  FiPhone,
  FiVoicemail,
} from 'react-icons/fi';
import { Button, Input } from '@/components/ui';
import { toast } from '@/lib/stores/toast';
import { useSipStore } from '@/lib/stores/sip';
import { useVoicemailDrop } from '@/lib/hooks/useCallDisposition';
import { usePermissions } from '@/lib/hooks/usePermissions';
import type { CallLine } from '@/lib/sip/types';
import { formatPhoneUS } from '@/lib/utils/phone';

interface CallControlsProps {
  activeLine: CallLine;
  activeLineId: number;
  lines: CallLine[];
  lastRecording: Blob | null;
  showKeypad: boolean;
  userPhoneNumber?: string;
  onMuteToggle: () => void;
  onHoldToggle: () => void;
  holdBusy?: boolean;
  onHangUp: () => void;
  onRecordToggle: () => Promise<void>;
  onTransfer: (number: string, mode: 'blind' | 'attended') => Promise<void>;
  onCompleteAttendedTransfer: () => Promise<void>;
  onCancelAttendedTransfer: () => Promise<void>;
  onMergeLines: () => Promise<void>;
  onSplitConference: () => void;
  onDownloadRecording: () => void;
  onKeypadToggle: () => void;
  onDTMF: (key: string) => void;
  onAddCall: (number: string) => Promise<void>;
}

// Strips everything except digits, *, #, + (used for phone number inputs)
const PHONE_INPUT_SANITIZE = /[^\d*#+]/g;

// DTMF keypad keys
const dtmfKeys = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

// Sub-labels for DTMF keys
const keySubLabels: Record<string, string> = {
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
};

// Panel animation props (reusable for slide-in panels)
const panelInitial = { opacity: 0, height: 0, scale: 0.95 };
const panelAnimate = {
  opacity: 1,
  height: 'auto' as string | number,
  scale: 1,
  transition: { duration: 0.3, ease: 'easeOut' as const },
};
const panelExit = {
  opacity: 0,
  height: 0,
  scale: 0.95,
  transition: { duration: 0.2, ease: 'easeIn' as const },
};

/**
 * In-Call Controls Component
 * Modern web softphone design with framer-motion animations
 */
export function CallControls({
  activeLine,
  activeLineId,
  lines,
  lastRecording,
  showKeypad,
  onMuteToggle,
  onHoldToggle,
  holdBusy = false,
  onHangUp,
  onRecordToggle,
  onTransfer,
  onCompleteAttendedTransfer,
  onCancelAttendedTransfer,
  onMergeLines,
  onSplitConference,
  onDownloadRecording,
  onKeypadToggle,
  onDTMF,
  onAddCall,
  userPhoneNumber,
}: CallControlsProps) {
  const attendedTransferLineId = useSipStore((s) => s.attendedTransferLineId);
  const suppressDispositionOnce = useSipStore((s) => s.suppressDispositionOnce);
  const clearDispositionSuppress = useSipStore((s) => s.clearDispositionSuppress);
  // Controls the active engine supports. LiveKit lacks hold/transfer/conference/
  // recording until 3e, so those controls disable when it's active (SIP.js = all
  // true → no change). The store actions also guard, so this is UX, not safety.
  const capabilities = useSipStore((s) => s.capabilities);
  const voicemailDrop = useVoicemailDrop();
  // Hide the whole disposition feature (incl. this button) when the tenant's
  // "Dispositions" module is off (the single master switch, entitlements grid).
  const { isModuleEnabled, isLoading: permsLoading } = usePermissions();
  const dispositionEnabled = !permsLoading && isModuleEnabled('dispositions');
  const [showTransferInput, setShowTransferInput] = useState(false);
  const [transferNumber, setTransferNumber] = useState('');
  const [transferMode, setTransferMode] = useState<'blind' | 'attended'>('blind');
  const [showAddCallInput, setShowAddCallInput] = useState(false);
  const [addCallNumber, setAddCallNumber] = useState('');

  // Check if we can merge (2+ calls active — include 'holding' for race condition safety),
  // and only if the active engine supports conferencing.
  const canMerge =
    capabilities.conference &&
    lines.filter((l) => l.state === 'established' || l.state === 'held' || l.state === 'holding')
      .length >= 2;

  // Conference participants to list. The SIP model merges separate lines (each a
  // participant); an instant-conference engine (LiveKit) keeps everyone on the
  // active line — the original party plus its `conferenceParties`.
  const conferenceParticipants: { key: string; number: string; name?: string }[] =
    capabilities.instantConference
      ? [
          { key: 'primary', number: activeLine.remoteNumber, name: activeLine.remoteName },
          ...(activeLine.conferenceParties ?? []).map((n, i) => ({
            key: `party-${i}`,
            number: n,
          })),
        ]
      : lines
          .filter((l) => l.isInConference)
          .map((l) => ({ key: String(l.id), number: l.remoteNumber, name: l.remoteName }));

  // Force blind when the active engine can't do attended transfer (LiveKit), so
  // the button never silently no-ops on an unsupported mode.
  const effectiveTransferMode = capabilities.attendedTransfer ? transferMode : 'blind';

  const handleTransfer = async () => {
    if (!transferNumber) return;
    try {
      await onTransfer(transferNumber, effectiveTransferMode);
      setShowTransferInput(false);
      setTransferNumber('');
    } catch (error) {
      console.error('Transfer failed:', error);
      toast.error('Call transfer failed. Please try again.');
    }
  };

  const handleAddCall = async () => {
    if (!addCallNumber) return;
    try {
      await onAddCall(addCallNumber);
      setShowAddCallInput(false);
      setAddCallNumber('');
    } catch (error) {
      console.error('Add call failed:', error);
      toast.error('Failed to place second call. Please try again.');
    }
  };

  const handleAddCallKeyPress = (key: string) => {
    setAddCallNumber((prev) => prev + key);
  };

  // Feature B — "Leave Voicemail & Drop": log the call as voicemail (server
  // records source='voicemail_drop', skips the C lockout, keeps the A flag),
  // suppress the post-call prompt for it, then hang up. On failure we still
  // hang up but let the normal disposition prompt appear.
  const handleVoicemailDrop = async () => {
    const callRecordId = activeLine.callRecordId;
    if (callRecordId != null) {
      // line.duration isn't finalized until hangup, so compute the live
      // talk-time from answerTime — otherwise a long voicemail-drop would log
      // 0s and never trip the audit flag.
      const liveDurationSecs = activeLine.answerTime
        ? Math.max(0, Math.floor((Date.now() - activeLine.answerTime.getTime()) / 1000))
        : activeLine.duration || 0;
      // Suppress the post-call prompt up-front, so a remote hangup landing during
      // the request doesn't pop a stray modal for a call we're already logging.
      suppressDispositionOnce(callRecordId);
      try {
        await voicemailDrop.mutateAsync({
          callId: callRecordId,
          clientDurationSecs: liveDurationSecs,
        });
      } catch {
        // Log failed (e.g. the call ran too long to drop as voicemail) — un-
        // suppress so the normal disposition prompt appears and the agent sets
        // the outcome properly.
        clearDispositionSuppress();
        toast.error('Could not log the voicemail. Please set the outcome after the call.');
      }
    }
    onHangUp();
  };

  return (
    <div className="space-y-2">
      {/* Primary Actions Bar — hidden while the in-call keypad is open so the
          keypad takes its place (RingCentral-style), not a dropdown below it. */}
      <div
        className={`flex flex-wrap items-center justify-center gap-2 p-2 ${
          showKeypad || showAddCallInput || showTransferInput ? 'hidden' : ''
        }`}
      >
        {/* Mute */}
        <motion.button
          whileHover={{ scale: 1.05, y: -1 }}
          whileTap={{ scale: 0.92 }}
          onClick={onMuteToggle}
          aria-label={activeLine.isMuted ? 'Unmute microphone' : 'Mute microphone'}
          aria-pressed={activeLine.isMuted}
          className={`group relative flex items-center gap-2 px-2 py-2.5 rounded-lg font-medium text-sm transition-colors duration-200 ${
            activeLine.isMuted
              ? 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25 ring-1 ring-red-500/30'
              : 'bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)] shadow-sm'
          }`}
        >
          <AnimatePresence mode="wait">
            {activeLine.isMuted ? (
              <motion.span
                key="muted"
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <FiMicOff className="w-4 h-4" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="unmuted"
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <FiMic className="w-4 h-4" aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>
          <span className="hidden sm:inline" aria-hidden="true">
            {activeLine.isMuted ? 'Unmute' : 'Mute'}
          </span>
        </motion.button>

        {/* Hold */}
        <motion.button
          whileHover={{ scale: 1.05, y: -1 }}
          whileTap={{ scale: 0.92 }}
          onClick={onHoldToggle}
          disabled={!capabilities.hold || holdBusy}
          title={!capabilities.hold ? 'Hold is not available on this call' : undefined}
          aria-label={activeLine.isHeld ? 'Resume call' : 'Put call on hold'}
          aria-pressed={activeLine.isHeld}
          aria-busy={holdBusy}
          className={`group relative flex items-center gap-2 px-2 py-2.5 rounded-lg font-medium text-sm transition-colors duration-200 ${
            !capabilities.hold
              ? 'opacity-40 cursor-not-allowed'
              : holdBusy
                ? 'opacity-60 cursor-wait'
                : ''
          } ${
            activeLine.isHeld
              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 ring-1 ring-amber-500/30'
              : 'bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)] shadow-sm'
          }`}
        >
          <AnimatePresence mode="wait">
            {activeLine.isHeld ? (
              <motion.span
                key="held"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              >
                <FiPlay className="w-4 h-4" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="active"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
              >
                <FiPause className="w-4 h-4" aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>
          <span className="hidden sm:inline" aria-hidden="true">
            {activeLine.isHeld ? 'Resume' : 'Hold'}
          </span>
        </motion.button>

        {/* Keypad */}
        <motion.button
          whileHover={{ scale: 1.05, y: -1 }}
          whileTap={{ scale: 0.92 }}
          onClick={onKeypadToggle}
          aria-label={showKeypad ? 'Hide dialpad' : 'Show dialpad'}
          aria-expanded={showKeypad}
          className={`group relative flex items-center gap-2 px-2 py-2.5 rounded-lg font-medium text-sm transition-colors duration-200 ${
            showKeypad
              ? 'bg-[var(--primary-600)] text-white hover:bg-[var(--primary-700)] shadow-md'
              : 'bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)] shadow-sm'
          }`}
        >
          <FiGrid className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline" aria-hidden="true">
            Keypad
          </span>
          <motion.span animate={{ rotate: showKeypad ? 180 : 0 }} transition={{ duration: 0.3 }}>
            <FiChevronDown className="w-3 h-3" aria-hidden="true" />
          </motion.span>
        </motion.button>

        {/* Record */}
        <motion.button
          whileHover={{ scale: 1.05, y: -1 }}
          whileTap={{ scale: 0.92 }}
          onClick={onRecordToggle}
          disabled={!capabilities.recording}
          title={!capabilities.recording ? 'Recording is not available on this call' : undefined}
          aria-label={activeLine.isRecording ? 'Stop recording' : 'Start recording'}
          aria-pressed={activeLine.isRecording}
          className={`group relative flex items-center gap-2 px-2 py-2.5 rounded-lg font-medium text-sm transition-colors duration-200 ${
            !capabilities.recording ? 'opacity-40 cursor-not-allowed' : ''
          } ${
            activeLine.isRecording
              ? 'bg-red-500 text-white hover:bg-red-600 shadow-md shadow-red-500/25'
              : 'bg-[var(--background)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)] shadow-sm'
          }`}
        >
          <FiDisc
            className={`w-4 h-4 ${activeLine.isRecording ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline" aria-hidden="true">
            {activeLine.isRecording ? 'Stop' : 'Record'}
          </span>
          {activeLine.isRecording && (
            <span className="flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-2 w-2 rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
          )}
        </motion.button>
      </div>

      {/* Secondary Actions Bar — also hidden while the keypad is open. */}
      <div
        className={`flex items-center justify-center gap-1 flex-wrap ${
          showKeypad || showAddCallInput || showTransferInput ? 'hidden' : ''
        }`}
      >
        {/* Add Call */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            setShowAddCallInput(!showAddCallInput);
            setShowTransferInput(false);
          }}
          disabled={!capabilities.conference && !capabilities.attendedTransfer}
          title={
            !capabilities.conference && !capabilities.attendedTransfer
              ? 'Adding a second call is not available on this call'
              : undefined
          }
          aria-label={showAddCallInput ? 'Cancel adding call' : 'Add another call'}
          aria-expanded={showAddCallInput}
          className={`flex items-center gap-2 px-2 py-2 rounded-lg font-medium text-sm transition-colors duration-200 ${
            !capabilities.conference && !capabilities.attendedTransfer
              ? 'opacity-40 cursor-not-allowed'
              : ''
          } ${
            showAddCallInput
              ? 'bg-[var(--primary-600)] text-white hover:bg-[var(--primary-700)]'
              : 'bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)]'
          }`}
        >
          <FiUserPlus className="w-4 h-4" aria-hidden="true" />
          <span aria-hidden="true">Add Call</span>
        </motion.button>

        {/* Transfer */}
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            setShowTransferInput(!showTransferInput);
            setShowAddCallInput(false);
          }}
          disabled={!capabilities.transfer}
          title={!capabilities.transfer ? 'Transfer is not available on this call' : undefined}
          aria-label={showTransferInput ? 'Cancel transfer' : 'Transfer call'}
          aria-expanded={showTransferInput}
          className={`flex items-center gap-2 px-2 py-2 rounded-lg font-medium text-sm transition-colors duration-200 ${
            !capabilities.transfer ? 'opacity-40 cursor-not-allowed' : ''
          } ${
            showTransferInput
              ? 'bg-[var(--primary-600)] text-white hover:bg-[var(--primary-700)]'
              : 'bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)]'
          }`}
        >
          <FiPhoneForwarded className="w-4 h-4" aria-hidden="true" />
          <span aria-hidden="true">Transfer</span>
        </motion.button>

        {/* Merge */}
        <motion.button
          whileHover={canMerge ? { scale: 1.05 } : {}}
          whileTap={canMerge ? { scale: 0.92 } : {}}
          onClick={onMergeLines}
          disabled={!canMerge}
          aria-label={
            canMerge
              ? 'Merge calls into conference'
              : 'Merge calls (requires 2 or more active calls)'
          }
          aria-disabled={!canMerge}
          className={`flex items-center gap-2 px-2 py-2 rounded-lg font-medium text-sm transition-colors duration-200 ${
            canMerge
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 ring-1 ring-emerald-500/30'
              : 'bg-[var(--muted)]/50 text-[var(--muted-foreground)] cursor-not-allowed opacity-50'
          }`}
        >
          <FiUsers className="w-4 h-4" aria-hidden="true" />
          <span aria-hidden="true">{canMerge ? 'Merge Calls' : 'Merge'}</span>
        </motion.button>

        {/* Split Conference — only on the merge model (SIP). Instant-conference
            engines (LiveKit) share one SFU room, so there are no lines to split. */}
        <AnimatePresence>
          {activeLine.isInConference && !capabilities.instantConference && (
            <motion.button
              initial={{ opacity: 0, scale: 0.8, width: 0 }}
              animate={{ opacity: 1, scale: 1, width: 'auto' }}
              exit={{ opacity: 0, scale: 0.8, width: 0 }}
              onClick={onSplitConference}
              aria-label="Split conference into separate calls"
              className="flex items-center gap-2 px-2 py-2 rounded-lg font-medium text-sm bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--primary-100)] dark:hover:bg-[var(--primary-900)] transition-colors duration-200 overflow-hidden"
            >
              <FiArrowRight className="w-4 h-4" aria-hidden="true" />
              <span aria-hidden="true">Split</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Conference Participants */}
      <AnimatePresence>
        {activeLine.isInConference && (
          <motion.div
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            className="overflow-hidden rounded-xl border border-emerald-200 dark:border-emerald-700 bg-gradient-to-r from-emerald-50 to-emerald-100/50 dark:from-emerald-900/30 dark:to-emerald-800/20 shadow-lg"
          >
            <div className="p-3">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-2 flex items-center gap-1.5">
                <FiUsers className="w-3.5 h-3.5" />
                Conference Participants
              </p>
              <div className="space-y-1.5">
                {conferenceParticipants.map((p, i) => (
                  <motion.div
                    key={p.key}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--background)]/80 text-sm"
                  >
                    <FiPhone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-medium text-[var(--foreground)]">
                      {p.name || formatPhoneUS(p.number)}
                    </span>
                    {p.name && (
                      <span className="text-xs text-[var(--muted-foreground)]">
                        {formatPhoneUS(p.number)}
                      </span>
                    )}
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* In-call DTMF keypad — opens IN PLACE of the controls (between the caller
          number above and the End Call button below), integrated into the call
          card rather than as a floating dropdown. */}
      <AnimatePresence>
        {showKeypad && (
          <motion.div
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            className="overflow-hidden"
          >
            <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-2 pt-1">
              {dtmfKeys.flat().map((key, index) => (
                <motion.button
                  key={key}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: index * 0.015, duration: 0.12 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => onDTMF(key)}
                  aria-label={`Dial ${key}`}
                  className="group relative flex h-12 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--background)] transition-colors duration-150 hover:border-[var(--primary-400)] hover:bg-[var(--primary-50)] dark:hover:bg-[var(--primary-900)]/40"
                >
                  <span className="text-xl font-semibold text-[var(--foreground)] group-hover:text-[var(--primary-600)]">
                    {key}
                  </span>
                  {keySubLabels[key] && (
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-medium tracking-widest text-[var(--muted-foreground)]">
                      {keySubLabels[key]}
                    </span>
                  )}
                </motion.button>
              ))}
            </div>
            <div className="mt-2 flex justify-center">
              <button
                type="button"
                onClick={onKeypadToggle}
                className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
              >
                <FiChevronDown className="h-3.5 w-3.5 rotate-180" aria-hidden="true" />
                Hide keypad
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Call Panel — compact, input only (no mini dialpad) */}
      <AnimatePresence>
        {showAddCallInput && (
          <motion.div
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            className="overflow-hidden"
          >
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddCallInput(false)}
                className="flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
              >
                <FiArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
              <p className="text-xs text-[var(--muted-foreground)] text-center">
                Add call &mdash; current call will be held
                {userPhoneNumber && <> &middot; From {formatPhoneUS(userPhoneNumber)}</>}
              </p>
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="Enter number..."
                  value={addCallNumber}
                  onChange={(e) =>
                    setAddCallNumber(e.target.value.replace(PHONE_INPUT_SANITIZE, ''))
                  }
                  className="flex-1 text-center font-semibold"
                />
                <Button
                  variant="success"
                  onClick={handleAddCall}
                  disabled={!addCallNumber}
                  className="px-4"
                >
                  <FiPhone className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Transfer Panel */}
      <AnimatePresence>
        {showTransferInput && (
          <motion.div
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            className="overflow-hidden"
          >
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setShowTransferInput(false)}
                className="flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
              >
                <FiArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
              {/* Transfer Mode Tabs — compact. Only shown when the engine supports
                  attended transfer (LiveKit = blind only, so the tabs are hidden). */}
              {capabilities.attendedTransfer && (
                <div className="flex p-0.5 bg-[var(--muted)] rounded-lg">
                  <button
                    onClick={() => setTransferMode('blind')}
                    className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-all duration-200 relative ${
                      transferMode === 'blind'
                        ? 'text-[var(--foreground)] shadow-sm'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {transferMode === 'blind' && (
                      <motion.div
                        className="absolute inset-0 bg-[var(--background)] rounded-md"
                        layoutId="transfer-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <span className="relative z-10">Blind</span>
                  </button>
                  <button
                    onClick={() => setTransferMode('attended')}
                    className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-all duration-200 relative ${
                      transferMode === 'attended'
                        ? 'text-[var(--foreground)] shadow-sm'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {transferMode === 'attended' && (
                      <motion.div
                        className="absolute inset-0 bg-[var(--background)] rounded-md"
                        layoutId="transfer-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <span className="relative z-10">Attended</span>
                  </button>
                </div>
              )}

              {/* Transfer Input */}
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="Destination number..."
                  value={transferNumber}
                  onChange={(e) =>
                    setTransferNumber(e.target.value.replace(PHONE_INPUT_SANITIZE, ''))
                  }
                  className="flex-1"
                />
                <Button
                  variant="primary"
                  onClick={handleTransfer}
                  disabled={!transferNumber}
                  className="px-4"
                >
                  {effectiveTransferMode === 'blind' ? 'Transfer' : 'Consult'}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Attended Transfer In Progress */}
      <AnimatePresence>
        {attendedTransferLineId && (
          <motion.div
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            className="overflow-hidden rounded-xl border border-amber-200 dark:border-amber-700 bg-gradient-to-r from-amber-50 to-amber-100/50 dark:from-amber-900/30 dark:to-amber-800/20 shadow-lg"
          >
            <div className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                    Attended Transfer in Progress
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                    Speaking with transfer target
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="success"
                    size="sm"
                    onClick={onCompleteAttendedTransfer}
                    className="shadow-sm"
                  >
                    <FiCheck className="w-4 h-4 mr-1" />
                    Complete
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={onCancelAttendedTransfer}
                    className="shadow-sm"
                  >
                    <FiX className="w-4 h-4 mr-1" />
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Download Recording */}
      <AnimatePresence>
        {lastRecording && (
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onDownloadRecording}
            aria-label="Download call recording"
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-medium text-sm hover:from-emerald-600 hover:to-emerald-700 transition-colors duration-200 shadow-md hover:shadow-lg"
          >
            <FiDownload className="w-5 h-5" aria-hidden="true" />
            <span>Download Recording</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Leave Voicemail & Drop (feature B) — hidden when QA is off for the tenant */}
      {dispositionEnabled && (
        <motion.button
          whileHover={{ scale: 1.02, y: -1 }}
          whileTap={{ scale: 0.96 }}
          onClick={handleVoicemailDrop}
          disabled={voicemailDrop.isPending}
          aria-label="Leave voicemail and drop the call"
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 text-white font-semibold hover:from-amber-600 hover:to-amber-700 transition-colors duration-200 shadow-lg shadow-amber-500/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FiVoicemail className="w-5 h-5" aria-hidden="true" />
          <span>{voicemailDrop.isPending ? 'Logging…' : 'Leave Voicemail & Drop'}</span>
        </motion.button>
      )}

      {/* End Call Button */}
      <motion.button
        whileHover={{ scale: 1.02, y: -1 }}
        whileTap={{ scale: 0.96 }}
        onClick={onHangUp}
        aria-label="End current call"
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-red-500 via-red-500 to-rose-600 text-white font-semibold hover:from-red-600 hover:to-rose-700 transition-colors duration-200 shadow-lg shadow-red-500/20 hover:shadow-xl hover:shadow-red-500/30 relative overflow-hidden"
      >
        {/* Animated shine sweep */}
        <motion.div
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent"
          animate={{ x: ['-100%', '200%'] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'linear', repeatDelay: 2 }}
          style={{ width: '40%' }}
        />
        <FiPhoneOff className="w-5 h-5 relative z-10" aria-hidden="true" />
        <span className="relative z-10">End Call</span>
      </motion.button>
    </div>
  );
}
