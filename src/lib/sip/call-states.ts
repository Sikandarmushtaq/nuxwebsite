/**
 * Canonical call-state classifications — the single source of truth for what a
 * line's {@link CallState} means across the UI (main dialer, phone layout,
 * in-call indicator, picture-in-picture window, call display).
 *
 * Why this module exists: the "is this line in a call?" state list was
 * copy-pasted in 5+ components and drifted out of sync with the SIP engine.
 * Every copy listed the never-assigned `'holding'` but omitted the real
 * `'transferring'` state, so the moment a user started a transfer the line went
 * to `'transferring'`, none of the copies recognised it as an active call, and
 * the entire in-call UI (call display, controls, keypad, PiP, indicator)
 * vanished mid-call.
 *
 * {@link isActiveCallState} is deliberately COMPLEMENT-based — a call is active
 * unless the line is idle/ended/error — so any future live state is treated as
 * "in a call" by default and can never silently blank the UI again.
 */
import type { CallState } from './types';

/** States in which NO call is present on the line. Everything else is "in a call". */
export const INACTIVE_CALL_STATES = [
  'idle',
  'ended',
  'error',
] as const satisfies readonly CallState[];

/** Pre-answer states — ringing / call setup, before two-way audio. */
export const CONNECTING_CALL_STATES = [
  'dialing',
  'ringing',
  'connecting',
] as const satisfies readonly CallState[];

/** On-hold states (`'held'` is what the engine sets; `'holding'` kept for completeness). */
export const HELD_CALL_STATES = ['held', 'holding'] as const satisfies readonly CallState[];

/**
 * True when the line currently has a live call — any state other than
 * idle/ended/error. Includes `'transferring'` (and any future live state).
 */
export function isActiveCallState(state: CallState | null | undefined): boolean {
  return state != null && !(INACTIVE_CALL_STATES as readonly string[]).includes(state);
}

/** True while the call is still connecting (ringing / setup, pre-answer). */
export function isConnectingCallState(state: CallState | null | undefined): boolean {
  return state != null && (CONNECTING_CALL_STATES as readonly string[]).includes(state);
}

/** True while the call is on hold. */
export function isHeldCallState(state: CallState | null | undefined): boolean {
  return state != null && (HELD_CALL_STATES as readonly string[]).includes(state);
}
