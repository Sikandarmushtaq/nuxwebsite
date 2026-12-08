'use client';

/**
 * Phone Page
 *
 * Main softphone interface with dialpad, call controls, and recent calls.
 * Handles call management, recording, and transfers.
 * SIP connection is managed by SipProvider in the layout.
 *
 * @module app/phone/page
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { FiWifiOff } from 'react-icons/fi';
import { Card, CardContent } from '@/components/ui';
import { type Call } from '@/lib/api';
import { useSipStore } from '@/lib/stores/sip';
import { useAuthStore } from '@/lib/stores/auth';
import { useSipConnection } from '@/lib/providers/SipProvider';
import { useConnectionGrace } from '@/lib/hooks/useConnectionGrace';
import { useCalls } from '@/lib/hooks';
import { toast } from '@/lib/stores/toast';
import type { DTMFTone } from '@/lib/sip/types';
import { isActiveCallState } from '@/lib/sip/call-states';
import { callAudioService } from '@/lib/sip';
import { downloadRecordingBlob } from '@/lib/utils/download';
import { isOwnNumber, toE164 } from '@/lib/utils/phone';
import { DEFAULT_PHONE_REGION, type CountryCode } from '@/lib/utils/phone-format';
import { CountrySelect } from '@/components/phone/CountrySelect';

// Import modular phone components
import {
  ConnectionStatus,
  IncomingCallModal,
  RecentCalls,
  CallControls,
  Dialpad,
  ActiveLinesIndicator,
  CallDisplay,
  ListDialerCard,
  ListDialerUploadModal,
} from '@/components/phone';
import { FiList } from 'react-icons/fi';
import { useListDialerStore } from '@/lib/stores/listDialer';

// This client dials UK (primary) and US only.
const DIALER_COUNTRIES: CountryCode[] = ['GB', 'US'];

export default function PhonePage() {
  const searchParams = useSearchParams();

  // SIP connection managed by SipProvider - get status from context
  const { isConnecting } = useSipConnection();

  const {
    isRegistered,
    registrationError,
    lines,
    activeLineId,
    incomingCall,
    isAnswering,
    isOnline,
    callStats,
    lastAutoRecording,
    makeCall,
    answerCall,
    rejectCall,
    endCall,
    holdCall,
    unholdCall,
    switchToLine,
    muteCall,
    unmuteCall,
    sendDTMF,
    transferCall,
    startRecording,
    stopRecording,
    startAttendedTransfer,
    completeAttendedTransfer,
    cancelAttendedTransfer,
    mergeLines,
    splitConference,
    addConferenceParty,
    capabilities,
    clearLastAutoRecording,
    attendedTransferLineId,
    isCallBusy,
    isHoldBusy,
  } = useSipStore();

  // Grace-buffered registration: during a brief WSS blip (self-heals in ~1-2s)
  // keep the dialer usable instead of hard-disabling it. Only the transient
  // "reconnecting" window counts as still-usable; a real drop (grace elapsed)
  // or hard error falls back to the raw `isRegistered` (dialer disabled).
  const connUi = useConnectionGrace();
  const uiRegistered = isRegistered || connUi === 'reconnecting';

  // Get current user to prevent self-calling
  const user = useAuthStore((state) => state.user);

  const cardWrapperRef = useRef<HTMLDivElement>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dialCountry, setDialCountry] = useState<CountryCode>(DEFAULT_PHONE_REGION);
  const [lastDialed, setLastDialed] = useState('');
  const [callDuration, setCallDuration] = useState(0);
  const [lastRecording, setLastRecording] = useState<Blob | null>(null);
  const [showKeypad, setShowKeypad] = useState(false);
  const [dtmfDigits, setDtmfDigits] = useState('');
  const [listDialerModalOpen, setListDialerModalOpen] = useState(false);

  // Read list-dialer status so the header pill can swap between
  // "Upload" (idle) and a status nudge (active campaign).
  const listDialerStatus = useListDialerStore((s) => s.status);

  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Read phone number from URL params (for deep linking from contacts)
  useEffect(() => {
    const dialFromUrl = searchParams.get('dial');
    if (dialFromUrl) {
      // Strip all non-digit characters for clean phone number
      const cleanNumber = dialFromUrl.replace(/\D/g, '');
      setPhoneNumber(cleanNumber);
    }
  }, [searchParams]);

  // Use TanStack Query for recent calls
  const {
    data: recentCalls = [],
    isLoading: isLoadingHistory,
    isFetching: isFetchingHistory,
    error: historyError,
    refetch: refetchRecentCalls,
  } = useCalls(10);

  // Get active line
  const activeLine = lines.find((l) => l.id === activeLineId);
  // Active whenever the line isn't idle/ended/error — includes 'transferring',
  // which the old inline list omitted (so transfers blanked the call UI).
  const isInCall = !!activeLine && isActiveCallState(activeLine.state);

  // Update call duration - derives from answerTime (talk time, not ring time)
  useEffect(() => {
    const updateDuration = () => {
      // Use answerTime for duration display - this is when the call was actually connected
      // Not startTime which is when ringing began
      if (activeLine?.answerTime) {
        const elapsed = Math.floor((Date.now() - new Date(activeLine.answerTime).getTime()) / 1000);
        setCallDuration(elapsed);
      }
    };

    if (activeLine?.state === 'established' && activeLine.answerTime) {
      // Set initial duration immediately (handles remount case)
      updateDuration();
      // Then update every second
      durationIntervalRef.current = setInterval(updateDuration, 1000);
    } else {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
      setCallDuration(0);
    }

    return () => {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
      }
    };
  }, [activeLine?.state, activeLine?.answerTime]);

  // Auto-download recording when call ends during recording
  useEffect(() => {
    if (lastAutoRecording) {
      downloadRecordingBlob(lastAutoRecording.blob, 'call-recording');
      toast.success('Recording auto-downloaded');
      clearLastAutoRecording();
    }
  }, [lastAutoRecording, clearLastAutoRecording]);

  // Handlers
  const handleKeyPress = (key: string) => {
    setPhoneNumber((prev) => prev + key);
    if (isInCall && activeLineId) {
      sendDTMF(activeLineId, key as DTMFTone);
    }
  };

  const handleBackspace = () => {
    setPhoneNumber((prev) => prev.slice(0, -1));
  };

  const handleCall = async () => {
    if (phoneNumber.length === 0 || !uiRegistered || isCallBusy) return;

    // Prevent calling own number
    if (isOwnNumber(phoneNumber, user?.senderPhone, user?.phoneNumbers)) {
      toast.error('You cannot call your own number');
      return;
    }

    try {
      // Dial the E.164 for the selected country; pass feature/short codes (*67)
      // through untouched.
      const dialTarget = /[*#]/.test(phoneNumber)
        ? phoneNumber
        : toE164(phoneNumber, dialCountry) || phoneNumber;
      await makeCall(dialTarget);
      setLastDialed(phoneNumber);
      setPhoneNumber('');
    } catch (error) {
      console.error('Failed to make call:', error);
      toast.error(
        error instanceof Error ? error.message : 'Failed to make call. Please try again.'
      );
    }
  };

  const handleHangUp = async () => {
    if (activeLineId && !isCallBusy) {
      await endCall(activeLineId);
      setDtmfDigits('');
      setShowKeypad(false);
    }
  };

  const handleMuteToggle = () => {
    if (!activeLineId) return;
    if (activeLine?.isMuted) {
      unmuteCall(activeLineId);
    } else {
      muteCall(activeLineId);
    }
  };

  const handleHoldToggle = async () => {
    if (!activeLineId) return;
    if (activeLine?.isHeld) {
      // If there are multiple calls, use switchToLine which atomically holds the other
      // and unholds this one. Otherwise, just unhold.
      const otherActive = lines.find(
        (l) => l.id !== activeLineId && l.state === 'established' && !l.isHeld
      );
      if (otherActive) {
        await switchToLine(activeLineId);
      } else {
        await unholdCall(activeLineId);
      }
    } else {
      await holdCall(activeLineId);
    }
  };

  const handleAnswerIncoming = async () => {
    // Store handles double-click protection via centralized isAnswering state
    if (incomingCall) {
      await answerCall(incomingCall.lineId);
    }
  };

  const handleRejectIncoming = async () => {
    if (incomingCall) {
      await rejectCall(incomingCall.lineId);
    }
  };

  const handleCallFromHistory = (call: Call) => {
    const number = call.direction === 'inbound' ? call.caller : call.callee;
    setPhoneNumber(number.replace(/\D/g, ''));
  };

  const handleRecordToggle = async () => {
    if (!activeLineId) return;
    try {
      if (activeLine?.isRecording) {
        const recording = await stopRecording(activeLineId);
        // Clear auto-recording since user manually stopped
        clearLastAutoRecording();
        if (recording) {
          setLastRecording(recording);
          toast.success('Recording saved');
        }
      } else {
        await startRecording(activeLineId);
        toast.info('Recording started (will auto-download if call ends)');
      }
    } catch (error) {
      console.error('Recording error:', error);
      toast.error(error instanceof Error ? error.message : 'Recording operation failed');
    }
  };

  const handleDownloadRecording = () => {
    if (!lastRecording) return;
    try {
      downloadRecordingBlob(lastRecording, 'manual-recording');
      setLastRecording(null);
      toast.success('Recording downloaded');
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download recording');
    }
  };

  const handleTransfer = async (number: string, mode: 'blind' | 'attended') => {
    if (!activeLineId) return;
    if (isOwnNumber(number, user?.senderPhone, user?.phoneNumbers)) {
      toast.error('You cannot transfer to your own number');
      return;
    }
    if (mode === 'blind') {
      await transferCall(activeLineId, number);
    } else {
      await startAttendedTransfer(activeLineId, number);
    }
  };

  const handleCompleteAttendedTransfer = async () => {
    if (!attendedTransferLineId) return;
    try {
      await completeAttendedTransfer(attendedTransferLineId);
      toast.success('Transfer completed successfully');
    } catch (error) {
      console.error('Complete transfer failed:', error);
      toast.error('Failed to complete transfer');
    }
  };

  const handleCancelAttendedTransfer = async () => {
    if (!attendedTransferLineId) return;
    try {
      await cancelAttendedTransfer(attendedTransferLineId);
      toast.info('Transfer cancelled');
    } catch (error) {
      console.error('Cancel transfer failed:', error);
      toast.error('Failed to cancel transfer');
    }
  };

  const handleMergeLines = async () => {
    const activeLines = lines.filter(
      (l) => l.state === 'established' || l.state === 'held' || l.state === 'holding'
    );
    if (activeLines.length >= 2) {
      try {
        await mergeLines(activeLines[0].id, activeLines[1].id);
        toast.success('Calls merged into conference');
      } catch (error) {
        console.error('Merge failed:', error);
        toast.error(error instanceof Error ? error.message : 'Failed to merge calls');
      }
    }
  };

  const handleSplitConference = () => {
    if (activeLineId) {
      splitConference(activeLineId);
    }
  };

  const handleAddCall = async (number: string) => {
    if (!activeLineId) return;
    if (isOwnNumber(number, user?.senderPhone, user?.phoneNumbers)) {
      toast.error('You cannot call your own number');
      return;
    }
    try {
      if (capabilities.instantConference) {
        // Instant-conference engine (LiveKit): dial the party straight into the
        // current room — the SFU mixes it in. No hold, no second line, no merge.
        await addConferenceParty(number);
        toast.info('Adding party to the call...');
      } else {
        // SIP model: hold the current call, place a second line, then the user
        // merges the two into a conference.
        await holdCall(activeLineId);
        await makeCall(number);
        toast.info('First call on hold. Dialing second call...');
      }
    } catch (error) {
      console.error('Add call failed:', error);
      throw error;
    }
  };

  const handleKeypadToggle = () => {
    setShowKeypad((prev) => {
      if (prev) setDtmfDigits(''); // Clear digits when closing keypad
      return !prev;
    });
  };

  const handleDTMF = (key: string) => {
    if (activeLineId) {
      callAudioService.playDTMF(key);
      sendDTMF(activeLineId, key as DTMFTone);
      setDtmfDigits((prev) => prev + key);
    }
  };

  const handleSpeedDial = async (speedDialNumber: string) => {
    if (!uiRegistered) return;

    // Prevent calling own number
    if (isOwnNumber(speedDialNumber, user?.senderPhone, user?.phoneNumbers)) {
      toast.error('You cannot call your own number');
      return;
    }

    try {
      await makeCall(speedDialNumber);
      toast.info('Speed dialing...');
    } catch (error) {
      console.error('Speed dial failed:', error);
      toast.error(error instanceof Error ? error.message : 'Speed dial failed. Please try again.');
    }
  };

  // Robot call state
  const robotCallState: 'idle' | 'dialing' | 'connected' | 'hold' | 'error' | 'ended' = !isInCall
    ? 'idle'
    : activeLine?.state === 'established'
      ? 'connected'
      : activeLine?.state === 'holding' || activeLine?.state === 'held'
        ? 'hold'
        : activeLine?.state === 'error'
          ? 'error'
          : activeLine?.state === 'ended'
            ? 'ended'
            : 'dialing';

  // Expose phone state for the global robot (in layout)
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).__phoneDigitCount = phoneNumber.length;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).__phoneCardRef = cardWrapperRef.current;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).__phoneCallState = robotCallState;
    // List-dialer mode hides the robot — the campaign panel needs the
    // visual real estate and the mascot's antics distract from real
    // outbound work. Layout polls this flag and conditionally renders.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).__phoneListDialerActive = listDialerStatus !== 'idle';
    return () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).__phoneDigitCount = 0;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).__phoneCardRef = null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).__phoneCallState = 'idle';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).__phoneListDialerActive = false;
    };
  }, [phoneNumber.length, robotCallState, listDialerStatus]);

  // List-Dialer button label adapts to current campaign state so the
  // header pill is informative without taking real estate.
  const listDialerButtonLabel =
    listDialerStatus === 'idle'
      ? 'List Dialer'
      : listDialerStatus === 'completed'
        ? 'View results'
        : listDialerStatus === 'paused'
          ? 'Campaign paused'
          : 'Campaign active';

  return (
    // h-full + flex-col lets the grid fill the leftover space inside <main>
    // (parent layout uses overflow-auto + p-6). No viewport math needed —
    // the grid is bounded by whatever real estate <main> gives us, and
    // each card scrolls internally rather than the page.
    <div className="h-full flex flex-col gap-3 min-h-0">
      {/* Slim header: page title + list-dialer launcher.
          Connection status moved BACK into the keypad card (it was there
          historically — users glance at the keypad for line health). */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-tight text-[var(--foreground)]">Phone</h1>
          <p className="text-sm text-[var(--muted-foreground)] leading-snug">
            Dial a number or upload a list to call sequentially.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setListDialerModalOpen(true)}
          className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border transition-colors ${
            listDialerStatus === 'idle'
              ? 'border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted)]/50'
              : 'border-[var(--primary-600)]/40 text-[var(--primary-600)] bg-[var(--primary-600)]/10 hover:bg-[var(--primary-600)]/15'
          }`}
          aria-label="Open list dialer"
        >
          <FiList className="w-4 h-4" />
          <span className="hidden sm:inline">{listDialerButtonLabel}</span>
        </button>
      </div>

      {/* Offline banner — full width when active. */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div
            className="bg-amber-500 dark:bg-amber-600 text-white px-4 py-3 rounded-lg flex items-center gap-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <FiWifiOff className="w-5 h-5 flex-shrink-0" />
            <div>
              <p className="font-medium">You are offline</p>
              <p className="text-sm opacity-90">
                Check your internet connection. Calls will resume when you&apos;re back online.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Incoming Call Modal - full screen on Phone page */}
      <AnimatePresence>
        {incomingCall && (
          <IncomingCallModal
            incomingCall={incomingCall}
            onAnswer={handleAnswerIncoming}
            onReject={handleRejectIncoming}
            isAnswering={isAnswering}
          />
        )}
      </AnimatePresence>

      {/* Layout adapts to the list-dialer state:
            • Idle  → original 2/3 + 1/3 grid; keypad centered with
                      `max-w-md mx-auto`, Recent Calls in slim right col.
            • Active → right-aligned 3-col strip (List 440 / Keypad 440 /
                       Recent 320) so the list panel slots in to the
                       left of the keypad without pushing it around.
          Single JSX tree with conditional classes so the dialpad +
          SIP-bound children never unmount during a campaign switch. */}
      <div
        className={
          listDialerStatus !== 'idle' ? 'flex-1 min-h-0 flex lg:justify-end' : 'flex-1 min-h-0'
        }
      >
        <div
          className={
            listDialerStatus !== 'idle'
              ? 'w-full grid grid-cols-1 gap-3 lg:w-auto lg:grid-cols-[440px_440px_320px] lg:h-full lg:min-h-0 lg:overflow-hidden'
              : 'w-full grid grid-cols-1 lg:grid-cols-3 gap-6 lg:h-full lg:min-h-0 lg:overflow-hidden'
          }
        >
          {/* Left: list dialer panel — rendered ONLY when active so the
              column truly vanishes from the grid and the keypad+Recent
              Calls flow back into the original 2/3+1/3 layout. */}
          {listDialerStatus !== 'idle' && (
            <div className="min-w-0 order-2 lg:order-1 h-full lg:overflow-y-auto">
              <ListDialerCard />
            </div>
          )}

          {/* Middle: keypad / call UI. In idle mode it sits centered in
              col-span-2 (original look). In active mode it's the middle
              of the 3-col strip with no max-width wrapper. */}
          <div
            ref={cardWrapperRef}
            className={
              listDialerStatus !== 'idle'
                ? 'order-1 lg:order-2 h-full lg:overflow-y-auto'
                : 'h-full lg:overflow-y-auto lg:col-span-2'
            }
          >
            <div className={listDialerStatus !== 'idle' ? 'h-full' : 'max-w-md mx-auto h-full'}>
              <Card className="h-full">
                <CardContent className="p-5 flex flex-col h-full">
                  {/* Connection Status — top of the keypad card, where users
                    have always looked for line health. */}
                  <div className="flex items-center justify-between mb-3 shrink-0">
                    <CountrySelect
                      value={dialCountry}
                      onChange={setDialCountry}
                      disabled={isCallBusy}
                      countries={DIALER_COUNTRIES}
                    />
                    <ConnectionStatus
                      isConnecting={isConnecting}
                      isRegistered={isRegistered}
                      registrationError={registrationError}
                    />
                  </div>

                  {/* Dialpad ↔ Call UI. Fills the remaining card height and scrolls
                      if content (e.g. the in-call keypad) exceeds it, so the End Call
                      button never leaves the card. In a call the content is centered, so
                      opening the keypad expands UP and down — not only downward. */}
                  <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                    <div className={`flex min-h-full flex-col ${isInCall ? 'justify-center' : ''}`}>
                      <AnimatePresence mode="wait" initial={false}>
                        {!isInCall ? (
                          <motion.div
                            key="dialpad-view"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                          >
                            <Dialpad
                              phoneNumber={phoneNumber}
                              isRegistered={uiRegistered}
                              isInCall={false}
                              collapsed={false}
                              isCallBusy={isCallBusy}
                              onKeyPress={handleKeyPress}
                              onBackspace={handleBackspace}
                              onCall={handleCall}
                              onNumberChange={setPhoneNumber}
                              onSpeedDial={handleSpeedDial}
                              dialCountry={dialCountry}
                              lastDialedNumber={lastDialed}
                              onRecallLast={() => setPhoneNumber(lastDialed)}
                            />
                          </motion.div>
                        ) : activeLine && activeLineId ? (
                          <motion.div
                            key="call-view"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                          >
                            <CallDisplay
                              activeLine={activeLine}
                              callDuration={callDuration}
                              callStats={callStats[activeLine.id]}
                              dtmfDigits={dtmfDigits}
                            />
                            <CallControls
                              activeLine={activeLine}
                              activeLineId={activeLineId}
                              lines={lines}
                              lastRecording={lastRecording}
                              showKeypad={showKeypad}
                              userPhoneNumber={user?.senderPhone}
                              onMuteToggle={handleMuteToggle}
                              onHoldToggle={handleHoldToggle}
                              holdBusy={isHoldBusy}
                              onHangUp={handleHangUp}
                              onRecordToggle={handleRecordToggle}
                              onTransfer={handleTransfer}
                              onCompleteAttendedTransfer={handleCompleteAttendedTransfer}
                              onCancelAttendedTransfer={handleCancelAttendedTransfer}
                              onMergeLines={handleMergeLines}
                              onSplitConference={handleSplitConference}
                              onDownloadRecording={handleDownloadRecording}
                              onKeypadToggle={handleKeypadToggle}
                              onDTMF={handleDTMF}
                              onAddCall={handleAddCall}
                            />
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Active Lines Indicator */}
                  <ActiveLinesIndicator
                    lines={lines}
                    activeLineId={activeLineId}
                    onSwitchToLine={async (lineId) => {
                      try {
                        await switchToLine(lineId);
                      } catch (error) {
                        console.error('Failed to switch line:', error);
                        toast.error('Failed to switch call');
                      }
                    }}
                  />
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Right: Recent Calls — slim column. order-3 in active mode so
              the mobile stacking goes keypad → list → recent; ignored when
              idle (no order classes → grid auto-flow). */}
          <div
            className={
              listDialerStatus !== 'idle'
                ? 'order-3 h-full lg:overflow-y-auto'
                : 'h-full lg:overflow-y-auto'
            }
          >
            <RecentCalls
              calls={recentCalls}
              isLoading={isLoadingHistory || isFetchingHistory}
              error={historyError}
              isRegistered={uiRegistered}
              onRefresh={() => refetchRecentCalls()}
              onCallFromHistory={handleCallFromHistory}
            />
          </div>
        </div>
      </div>

      {/* List Dialer upload modal — opened from the header button. Self-closes
          on successful parse; the campaign card then renders above the dialpad. */}
      <ListDialerUploadModal
        isOpen={listDialerModalOpen}
        onClose={() => setListDialerModalOpen(false)}
      />
    </div>
  );
}
