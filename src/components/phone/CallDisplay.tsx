'use client';

import React, { useMemo, useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FiPhone, FiPause } from 'react-icons/fi';
import { formatDuration } from '@/lib/utils/formatting';
import { useContactDisplayName } from '@/lib/hooks';
// Engine-agnostic remote audio stream for the waveform (SIP.js / LiveKit / Telnyx).
import { callEngine } from '@/lib/call/call-engine';
import type { CallLine, CallStats } from '@/lib/sip/types';
import { isConnectingCallState, isHeldCallState } from '@/lib/sip/call-states';

/**
 * Get human-readable call state text
 */
export function getCallStateText(state: CallLine['state']): string {
  switch (state) {
    case 'dialing':
      return 'Dialing';
    case 'ringing':
      return 'Ringing';
    case 'connecting':
      return 'Connecting';
    case 'established':
      return 'Connected';
    case 'holding':
    case 'held':
      return 'On Hold';
    case 'transferring':
      return 'Transferring';
    case 'ended':
      return 'Call Ended';
    case 'error':
      return 'Error';
    default:
      return '';
  }
}

interface CallDisplayProps {
  activeLine: CallLine;
  callDuration: number;
  callStats: CallStats | undefined;
  dtmfDigits?: string;
}

/** Get initials from a display name */
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

/** Derive a consistent gradient from a string */
function getGradient(str: string): string {
  const gradients = [
    'from-blue-500 to-indigo-600',
    'from-emerald-500 to-teal-600',
    'from-violet-500 to-purple-600',
    'from-rose-500 to-pink-600',
    'from-amber-500 to-orange-600',
    'from-cyan-500 to-blue-600',
    'from-fuchsia-500 to-pink-600',
    'from-teal-500 to-emerald-600',
  ];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return gradients[Math.abs(hash) % gradients.length];
}

const BAR_COUNT = 12;

/** Live audio waveform — uses Web Audio AnalyserNode on the remote MediaStream.
 *  Uses createMediaStreamSource (not createMediaElementSource) so it never
 *  interferes with audio playback. Retries every 500ms until the stream is available. */
function LiveAudioWaveform({ lineId, isMuted }: { lineId: number; isMuted: boolean }) {
  const [levels, setLevels] = useState<number[]>(() => new Array(BAR_COUNT).fill(2));
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectedStreamRef = useRef<MediaStream | null>(null);

  const tick = useCallback(() => {
    const analyser = analyserRef.current;
    if (analyser) {
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);

      const step = Math.max(1, Math.floor(data.length / BAR_COUNT));
      const newLevels: number[] = [];
      for (let i = 0; i < BAR_COUNT; i++) {
        const val = data[i * step] ?? 0;
        newLevels.push(2 + (val / 255) * 18);
      }
      setLevels(newLevels);
    }
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const connectToStream = useCallback(() => {
    const stream = callEngine.getRemoteAudioStream(lineId);

    if (!stream || stream.getAudioTracks().length === 0) {
      // Stream not ready yet — retry
      retryRef.current = setTimeout(connectToStream, 500);
      return;
    }

    // Already connected to this stream
    if (connectedStreamRef.current === stream && analyserRef.current) return;

    try {
      // Disconnect previous
      try {
        sourceRef.current?.disconnect();
        analyserRef.current?.disconnect();
      } catch {
        /* ignore */
      }

      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.75;
      analyserRef.current = analyser;

      // createMediaStreamSource — taps into the stream without rerouting audio
      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      // DO NOT connect analyser to destination — audio already plays via the <audio> element
      sourceRef.current = source;
      connectedStreamRef.current = stream;
    } catch {
      // Retry on failure
      retryRef.current = setTimeout(connectToStream, 1000);
    }
  }, [lineId]);

  useEffect(() => {
    connectToStream();
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      if (retryRef.current) clearTimeout(retryRef.current);
      try {
        sourceRef.current?.disconnect();
        analyserRef.current?.disconnect();
      } catch {
        /* ignore */
      }
      connectedStreamRef.current = null;
      analyserRef.current = null;
      sourceRef.current = null;
    };
  }, [connectToStream, tick]);

  return (
    <div className="flex items-end justify-center gap-[2px] h-5 mt-3">
      {levels.map((h, i) => (
        <motion.div
          key={i}
          className={`w-[3px] rounded-full ${
            isMuted ? 'bg-gray-400/40 dark:bg-gray-500/40' : 'bg-green-500/60 dark:bg-green-400/60'
          }`}
          animate={{ height: isMuted ? 2 : h }}
          transition={{ duration: 0.08, ease: 'linear' }}
        />
      ))}
    </div>
  );
}

/** Connecting dots — three bouncing dots */
function ConnectingDots() {
  return (
    <span className="inline-flex gap-1 ml-1">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-current"
          animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
          transition={{
            duration: 0.8,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: i * 0.15,
          }}
        />
      ))}
    </span>
  );
}

/**
 * Premium Call Display Component
 * Gradient avatar with initials, live audio waveform, smooth state transitions
 */
export function CallDisplay({ activeLine, callDuration, dtmfDigits }: CallDisplayProps) {
  const displayName = useContactDisplayName(activeLine.remoteNumber, activeLine.remoteName);
  const hasContactName = displayName !== activeLine.remoteNumber;

  const isConnecting = isConnectingCallState(activeLine.state);
  const isOnHold = isHeldCallState(activeLine.state);
  const isEstablished = activeLine.state === 'established';

  const initials = useMemo(() => getInitials(displayName), [displayName]);
  const gradient = useMemo(() => getGradient(displayName), [displayName]);

  const ringColor = isEstablished
    ? 'ring-green-500/40'
    : isOnHold
      ? 'ring-amber-500/40'
      : 'ring-blue-500/40';

  return (
    <div className="py-3 text-center">
      {/* Avatar */}
      <div className="relative w-20 h-20 mx-auto mb-3">
        {/* Pulse rings for connecting/ringing */}
        {isConnecting && (
          <>
            {[0, 0.6, 1.2].map((delay) => (
              <motion.div
                key={delay}
                className="absolute inset-0 rounded-full border-2 border-blue-400/30 dark:border-blue-300/20"
                animate={{ scale: [1, 2], opacity: [0.6, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeOut', delay }}
              />
            ))}
          </>
        )}

        {/* Green glow for established */}
        {isEstablished && (
          <motion.div
            className="absolute inset-[-4px] rounded-full bg-green-400/15 dark:bg-green-400/10"
            animate={{ scale: [1, 1.06, 1], opacity: [0.6, 0.3, 0.6] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {/* Hold breathing glow */}
        {isOnHold && (
          <motion.div
            className="absolute inset-[-4px] rounded-full bg-amber-400/15"
            animate={{ scale: [1, 1.06, 1], opacity: [0.5, 0.2, 0.5] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {/* Avatar circle */}
        <motion.div
          className={`w-20 h-20 rounded-full bg-gradient-to-br ${gradient} flex items-center justify-center ring-3 ${ringColor} shadow-xl relative overflow-hidden`}
          animate={isOnHold ? { scale: [1, 0.96, 1] } : {}}
          transition={{ duration: 2.5, repeat: isOnHold ? Infinity : 0, ease: 'easeInOut' }}
        >
          <AnimatePresence mode="wait">
            {isConnecting ? (
              <motion.div
                key="phone-icon"
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0, rotate: 30 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              >
                <motion.div
                  animate={{ rotate: [0, 12, -12, 8, -8, 0] }}
                  transition={{ duration: 0.6, repeat: Infinity, repeatDelay: 1 }}
                >
                  <FiPhone className="w-7 h-7 text-white/90" />
                </motion.div>
              </motion.div>
            ) : isOnHold ? (
              <motion.div
                key="hold-icon"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              >
                <FiPause className="w-7 h-7 text-white/80" />
              </motion.div>
            ) : (
              <motion.span
                key="initials"
                className="text-xl font-bold text-white select-none"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 350, damping: 25 }}
              >
                {initials}
              </motion.span>
            )}
          </AnimatePresence>

          {/* Connected flash */}
          {isEstablished && (
            <motion.div
              className="absolute inset-0 bg-white/20"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          )}
        </motion.div>
      </div>

      {/* Contact Name */}
      <motion.h2
        className="text-xl font-bold text-[var(--foreground)] mb-0.5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        {displayName}
      </motion.h2>

      {/* Phone Number */}
      <AnimatePresence>
        {hasContactName && (
          <motion.p
            className="text-sm text-[var(--muted-foreground)] mb-1"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            {activeLine.remoteNumber}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Call State Badge */}
      <motion.div
        className="flex items-center justify-center gap-2 mt-2"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.2 }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeLine.state}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${
              isEstablished
                ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                : isOnHold
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
            }`}
          >
            {isEstablished && (
              <motion.span
                className="w-2 h-2 rounded-full bg-green-500"
                animate={{ scale: [1, 1.3, 1], opacity: [1, 0.6, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
            )}
            <span>{getCallStateText(activeLine.state)}</span>
            {isConnecting && <ConnectingDots />}
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* Duration */}
      {isEstablished && (
        <motion.div
          className="mt-2"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3, duration: 0.4 }}
        >
          <span className="text-xl font-mono font-light tracking-wider text-[var(--foreground)]">
            {formatDuration(callDuration)}
          </span>
        </motion.div>
      )}

      {/* Live Audio Waveform — reacts to real audio, flat when muted */}
      {isEstablished && !dtmfDigits && (
        <LiveAudioWaveform lineId={activeLine.id} isMuted={activeLine.isMuted} />
      )}

      {/* DTMF digits display */}
      <AnimatePresence>
        {dtmfDigits && (
          <motion.div
            className="mt-3 flex justify-center"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <div className="inline-flex items-center gap-0.5 px-4 py-1.5 rounded-lg bg-[var(--muted)] text-2xl font-mono tracking-[0.15em] text-[var(--foreground)] select-all">
              {dtmfDigits.split('').map((digit, i) => (
                <motion.span
                  key={`${i}-${digit}`}
                  initial={{ opacity: 0, y: -8, scale: 1.4 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.12, ease: 'easeOut' }}
                >
                  {digit}
                </motion.span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
