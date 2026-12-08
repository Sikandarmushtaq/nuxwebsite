'use client';

import React, { useEffect, useRef, useCallback, useState } from 'react';
import { motion } from 'framer-motion';
import { FiPhone, FiZap, FiDelete } from 'react-icons/fi';
import { callAudioService } from '@/lib/sip';
import { useSpeedDial } from '@/lib/hooks';
import { toE164 } from '@/lib/utils/phone';
import {
  formatInternational,
  isPossibleNumber,
  detectCountry,
  countryFlag,
  type CountryCode,
} from '@/lib/utils/phone-format';

const dialPadKeys = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['*', '0', '#'],
];

const keySubLabels: Record<string, string> = {
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
  '0': '+',
};

interface DialpadProps {
  phoneNumber: string;
  isRegistered: boolean;
  isInCall: boolean;
  collapsed?: boolean;
  isCallBusy?: boolean;
  onKeyPress: (key: string) => void;
  onBackspace: () => void;
  onCall: () => void;
  onNumberChange: (value: string) => void;
  onSpeedDial?: (phoneNumber: string) => void;
  dialCountry: CountryCode;
  /** Last successfully dialed number — enables double-click redial when empty. */
  lastDialedNumber?: string;
  onRecallLast?: () => void;
}

/** Smooth easing for all animations */
const smoothEase = [0.22, 1, 0.36, 1] as const;

/**
 * Premium Dialpad Component
 * Digits animate in from below, glass-morphic buttons, gradient call button
 */
export function Dialpad({
  phoneNumber,
  isRegistered,
  isInCall,
  collapsed = false,
  isCallBusy = false,
  onKeyPress,
  onBackspace,
  onCall,
  onNumberChange,
  onSpeedDial,
  dialCountry,
  lastDialedNumber,
  onRecallLast,
}: DialpadProps) {
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);
  const longPressKeyRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [ripples, setRipples] = useState<Array<{ id: number; x: number; y: number; key: string }>>(
    []
  );
  const rippleIdRef = useRef(0);

  const { data: speedDialEntries } = useSpeedDial();

  const getSpeedDialEntry = useCallback(
    (position: number) => speedDialEntries?.find((e) => e.position === position),
    [speedDialEntries]
  );

  // Ripple effect on button press
  const addRipple = useCallback((key: string, e: React.MouseEvent | React.TouchEvent) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    const id = rippleIdRef.current++;
    setRipples((prev) => [...prev, { id, x: clientX - rect.left, y: clientY - rect.top, key }]);
  }, []);

  const removeRipple = useCallback((id: number) => {
    setRipples((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const handleKeyPress = useCallback(
    (key: string) => {
      callAudioService.playDTMF(key);
      onKeyPress(key);
    },
    [onKeyPress]
  );

  const handleLongPressStart = useCallback(
    (key: string) => {
      isLongPressRef.current = false;
      longPressKeyRef.current = key;

      if (key === '0') {
        longPressTimerRef.current = setTimeout(() => {
          isLongPressRef.current = true;
          callAudioService.playDTMF('0');
          onKeyPress('+');
        }, 500);
      } else if (/^[1-9]$/.test(key) && !isInCall) {
        const position = parseInt(key);
        const entry = getSpeedDialEntry(position);
        if (entry && onSpeedDial) {
          longPressTimerRef.current = setTimeout(() => {
            isLongPressRef.current = true;
            callAudioService.playDTMF(key);
            onSpeedDial(entry.phoneNumber);
          }, 500);
        }
      }
    },
    [onKeyPress, isInCall, getSpeedDialEntry, onSpeedDial]
  );

  const handleLongPressEnd = useCallback(
    (key: string) => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
      if (!isLongPressRef.current && longPressKeyRef.current === key) {
        if (key === '0' || /^[1-9]$/.test(key)) {
          handleKeyPress(key);
        }
      }
      isLongPressRef.current = false;
      longPressKeyRef.current = null;
    },
    [handleKeyPress]
  );

  const handleButtonClick = useCallback(
    (key: string) => {
      if (key !== '0' && !/^[1-9]$/.test(key)) {
        handleKeyPress(key);
      }
    },
    [handleKeyPress]
  );

  // Keyboard support
  useEffect(() => {
    const isEnabled = isRegistered || isInCall;
    if (!isEnabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inPhoneInput =
        target.tagName === 'INPUT' && target.classList.contains('phone-number-input');
      const inOtherField =
        (target.tagName === 'INPUT' && !inPhoneInput) || target.tagName === 'TEXTAREA';

      // Enter dials — from the number field, or when focus isn't in any text field.
      if (
        e.key === 'Enter' &&
        !isInCall &&
        !isCallBusy &&
        phoneNumber.length > 0 &&
        isRegistered &&
        (inPhoneInput || !inOtherField)
      ) {
        e.preventDefault();
        onCall();
        return;
      }

      // Editing directly in the number field → let the browser handle typing,
      // caret placement, text selection, copy/paste, and backspace-at-cursor.
      if (inPhoneInput || inOtherField) return;

      // Focus elsewhere → keep the "type anywhere to dial" convenience (with DTMF).
      if (/^[0-9*#]$/.test(e.key)) {
        e.preventDefault();
        handleKeyPress(e.key);
      } else if (e.key === '+') {
        e.preventDefault();
        callAudioService.playDTMF('0');
        onKeyPress('+');
      } else if (e.key === 'Backspace' && !isInCall) {
        e.preventDefault();
        onBackspace();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isRegistered,
    isInCall,
    phoneNumber,
    handleKeyPress,
    onBackspace,
    onCall,
    onKeyPress,
    isCallBusy,
  ]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // Preview (flag + E.164) is WYSIWYG — the ACTUAL dial target (same as
  // handleCall), so a number carrying a country code (leading 1 / +) shows
  // where it truly routes. Validity (✓ / ⚠), however, checks the RAW input
  // against the SELECTED country, so picking a country and typing a number
  // that isn't valid there warns — a useful "does this match?" signal.
  // Feature/short codes (*67 …) are passed through and never flagged.
  const hasNumber = phoneNumber.length > 0;
  const isSpecial = /[*#]/.test(phoneNumber);
  const dialE164 = hasNumber && !isSpecial ? toE164(phoneNumber, dialCountry) : '';
  const e164Preview = dialE164 ? formatInternational(dialE164) : '';
  const previewFlag = dialE164 ? countryFlag(detectCountry(dialE164, dialCountry)) : '';
  const isDialable =
    hasNumber && !isSpecial ? isPossibleNumber(phoneNumber, dialCountry) : hasNumber;
  const isReady = hasNumber && isRegistered && !isCallBusy;
  // When the field is empty, the call button becomes Redial: double-click it to
  // bring back the last dialed number (then click Call to dial it).
  const canRecall =
    !hasNumber && !!lastDialedNumber && isRegistered && !isCallBusy && !isInCall;

  if (collapsed) return null;

  return (
    <div>
      {/* Phone Number — real input: selectable, copyable, click to place the caret */}
      <div className="text-center mb-3 min-h-[56px] flex flex-col justify-center">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            inputMode="tel"
            autoComplete="off"
            value={phoneNumber}
            onChange={(e) => onNumberChange(e.target.value.replace(/[^\d*#+]/g, ''))}
            disabled={!isRegistered && !isInCall}
            placeholder={isRegistered ? 'Enter number' : 'Not connected'}
            className="phone-number-input w-full bg-transparent text-center text-3xl font-light tracking-wider text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none border-none disabled:cursor-not-allowed pb-1 selection:bg-[var(--primary-500)]/25 selection:text-[var(--foreground)]"
            aria-label="Phone number"
          />
          {/* Animated underline */}
          <motion.div
            className="absolute bottom-0 left-1/2 h-[2px] rounded-full bg-gradient-to-r from-[var(--primary-400)] to-[var(--primary-600)]"
            style={{ translateX: '-50%' }}
            animate={{ width: phoneNumber.length > 0 ? '50%' : '0%' }}
            transition={{ duration: 0.4, ease: smoothEase }}
          />
        </div>
      </div>

      {/* E.164 preview + validity — exactly what will be dialed */}
      <div className="text-center mb-4 min-h-[18px]">
        {e164Preview && (
          <span className="text-sm tracking-wide inline-flex items-center gap-2">
            <span className="text-[var(--muted-foreground)]">
              {previewFlag} {e164Preview}
            </span>
            <span
              title={
                isDialable
                  ? 'Valid number for the selected country'
                  : "Doesn't match the selected country — check the number or switch the flag"
              }
              className={
                isDialable
                  ? 'text-green-600 dark:text-green-500'
                  : 'text-amber-600 dark:text-amber-500'
              }
            >
              {isDialable ? '✓' : '⚠'}
            </span>
          </span>
        )}
      </div>

      {/* Dialpad Grid */}
      <div className="grid grid-cols-3 gap-2.5 mb-6" role="group" aria-label="Dialpad">
        {dialPadKeys.flat().map((key, index) => {
          const isSpeedDialKey = /^[1-9]$/.test(key);
          const speedDialEntry = isSpeedDialKey ? getSpeedDialEntry(parseInt(key)) : null;
          const hasSpeedDial = !isInCall && speedDialEntry !== null && speedDialEntry !== undefined;

          return (
            <motion.button
              key={key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.3,
                delay: index * 0.025,
                ease: smoothEase,
              }}
              whileHover={{
                scale: 1.04,
                transition: { duration: 0.15 },
              }}
              whileTap={{ scale: 0.93, transition: { duration: 0.08 } }}
              onClick={() => handleButtonClick(key)}
              onMouseDown={(e) => {
                addRipple(key, e);
                handleLongPressStart(key);
              }}
              onMouseUp={() => handleLongPressEnd(key)}
              onMouseLeave={() => {
                if (longPressTimerRef.current) {
                  clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onTouchStart={(e) => {
                addRipple(key, e);
                handleLongPressStart(key);
              }}
              onTouchEnd={() => handleLongPressEnd(key)}
              disabled={!isRegistered && !isInCall}
              className={`relative h-[60px] rounded-2xl font-semibold text-[var(--foreground)] disabled:opacity-40 disabled:cursor-not-allowed flex flex-col items-center justify-center overflow-hidden transition-colors duration-150 ${
                hasSpeedDial
                  ? 'bg-[var(--primary-50)] dark:bg-[var(--primary-900)]/40 border border-[var(--primary-200)] dark:border-[var(--primary-800)]'
                  : 'bg-[var(--muted)]/80 hover:bg-[var(--muted)] border border-transparent'
              }`}
              aria-label={`Dial ${key}${
                hasSpeedDial
                  ? `, hold to speed dial ${speedDialEntry?.name || speedDialEntry?.phoneNumber}`
                  : keySubLabels[key]
                    ? `, ${key === '0' ? 'hold for plus' : keySubLabels[key]}`
                    : ''
              }`}
            >
              {/* Ripple effect from touch point */}
              {ripples
                .filter((r) => r.key === key)
                .map((ripple) => (
                  <motion.span
                    key={ripple.id}
                    className="absolute rounded-full bg-[var(--foreground)]/10 pointer-events-none"
                    style={{ left: ripple.x - 5, top: ripple.y - 5, width: 10, height: 10 }}
                    initial={{ scale: 0, opacity: 0.4 }}
                    animate={{ scale: 10, opacity: 0 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    onAnimationComplete={() => removeRipple(ripple.id)}
                  />
                ))}

              {hasSpeedDial && (
                <FiZap className="absolute top-1.5 right-1.5 w-2.5 h-2.5 text-[var(--primary-500)]" />
              )}

              <span className="text-2xl leading-none relative z-10">{key}</span>
              {hasSpeedDial ? (
                <span className="text-[9px] text-[var(--primary-600)] font-normal truncate max-w-full px-1 mt-0.5 relative z-10">
                  {speedDialEntry?.name?.slice(0, 8) || speedDialEntry?.phoneNumber?.slice(-4)}
                </span>
              ) : keySubLabels[key] ? (
                <span className="text-[9px] text-[var(--muted-foreground)] font-medium tracking-[0.15em] mt-0.5 relative z-10">
                  {keySubLabels[key]}
                </span>
              ) : null}
            </motion.button>
          );
        })}
      </div>

      {/* Call/Delete Buttons */}
      {!isInCall && (
        <motion.div
          className="flex gap-3"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.35, ease: smoothEase }}
        >
          {/* Delete */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.95 }}
            onClick={onBackspace}
            disabled={phoneNumber.length === 0}
            className="flex-1 h-12 rounded-xl flex items-center justify-center gap-2 text-sm font-medium bg-[var(--muted)] text-[var(--foreground)] hover:bg-[var(--muted)]/80 disabled:opacity-30 transition-colors"
            aria-label="Delete last digit"
          >
            <FiDelete className="w-4 h-4" />
            Delete
          </motion.button>

          {/* Call Button — greyed when empty; double-click to redial the last number */}
          <motion.button
            whileHover={isReady ? { scale: 1.03, y: -1 } : {}}
            whileTap={isReady ? { scale: 0.97 } : {}}
            onClick={() => {
              if (isReady) onCall();
            }}
            onDoubleClick={() => {
              if (canRecall) onRecallLast?.();
            }}
            disabled={!isReady && !canRecall}
            className={`flex-[2] h-12 rounded-xl flex items-center justify-center gap-2 font-semibold text-white relative overflow-hidden transition-all duration-300 ${
              isReady
                ? 'bg-gradient-to-r from-green-500 to-emerald-600 shadow-lg shadow-green-500/25 hover:shadow-xl hover:shadow-green-500/30'
                : `bg-gray-300 dark:bg-gray-700 opacity-50 ${canRecall ? 'cursor-pointer' : 'cursor-not-allowed'}`
            }`}
            aria-label={canRecall ? 'Double-click to redial the last number' : `Call ${phoneNumber}`}
            title={canRecall ? 'Double-click to redial the last number' : undefined}
          >
            {/* Animated shine sweep */}
            {isReady && (
              <motion.div
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                animate={{ x: ['-100%', '200%'] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: 'linear', repeatDelay: 1 }}
                style={{ width: '50%' }}
              />
            )}
            <FiPhone className="w-5 h-5 relative z-10" />
            <span className="relative z-10">Call</span>
          </motion.button>
        </motion.div>
      )}
    </div>
  );
}
