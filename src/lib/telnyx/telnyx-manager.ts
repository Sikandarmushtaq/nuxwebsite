/**
 * Telnyx Manager — the Telnyx Programmable Voice call engine (Phase 2).
 *
 * A THIRD call engine that sits BESIDE the SIP.js and LiveKit engines behind the
 * shared `ICallEngine` contract, so the Zustand store and all call UI drive it
 * exactly like the others (see ../call/call-engine). SIP.js stays the fallback.
 *
 * WHY: put lossy-network agents (Pakistan) on Telnyx's global anycast media edge
 * (nearest PoP + colocated TURN) instead of a single self-hosted US node. The
 * browser talks WebRTC directly to Telnyx's gateway using a short-lived login
 * token minted server-side (`GET /telnyx/config`) — we never ship a static SIP
 * secret to the browser.
 *
 * SCOPE of Phase 2 (this file): the full single-call path — connect/register,
 * outbound dial → ringing → established, inbound ring → answer/decline, mute,
 * DTMF, hold/unhold, audio-device selection, live quality stats, and client-side
 * manual recording — mapped onto the existing `SipEvent`/`CallLine` model.
 *
 * DEFERRED (capabilities flags are OFF so the UI disables these controls rather
 * than letting a method throw in the agent's face):
 *   - blind / attended transfer  → needs Telnyx Call Control API server-side
 *   - conference                 → needs Telnyx Call Control API server-side
 * These are a later phase; the interface is deliberately SIP-shaped so the
 * store/UI stay unchanged.
 *
 * SIP-isms in `ICallEngine` that Telnyx has no equivalent for (SIP registration,
 * backup SIP server) are stubbed — "registered" here means "the WebRTC gateway
 * is ready to dial".
 *
 * @module lib/telnyx/telnyx-manager
 */

import {
  TelnyxRTC,
  SwEvent,
  NOTIFICATION_TYPE,
  type INotification,
  type Call,
} from '@telnyx/webrtc';

import { apiClient } from '@/lib/api/client';
import { callAudioService } from '@/lib/sip/call-audio-service';
// Reused, engine-agnostic call logging (same service the SIP and LiveKit engines
// use) — this is what gives Telnyx calls a callRecordId, so the post-call
// disposition prompt and frontend call history work identically.
import { callsService } from '@/lib/api';
import { normalizePhone } from '@/lib/utils/phone';
import { CallStatus, getUnansweredStatus } from '@/lib/constants/call-status';
import { TelnyxQualityMonitor } from './telnyx-quality';
import type { ApiResponse } from '@/lib/types/common';
import type { CallEngineCapabilities, ICallEngine } from '../call/types';
import type {
  SipEvent,
  SipEventHandler,
  SipConnectionState,
  CallLine,
  CallState,
  CallStats,
  MakeCallOptions,
  DTMFTone,
  SipCredentials,
  ServerInfo,
} from '../sip/types';

/** Phase 2 handles a single concurrent Telnyx call, always on this line id. */
const TX_LINE_ID = 1;

/**
 * Give up an outbound call the PSTN side never answered after this long, so the
 * UI can't get stuck in `dialing` forever. Matched to a typical PSTN ring ceiling.
 */
const DIAL_TIMEOUT_MS = 45_000;

/** How long to wait for `telnyx.ready` after connect() before failing. */
const READY_TIMEOUT_MS = 15_000;

/** Reconnect backoff (ms) after an UNINTENDED socket close, capped attempts. */
const RECONNECT_DELAYS_MS = [1_000, 3_000, 8_000];

/** Shape returned by `GET /api/v1/telnyx/config`. Static credential-connection
 *  login (in+out capable) — on-demand tokens can't receive inbound. */
interface TelnyxConfigData {
  enabled: boolean;
  login: string | null;
  password: string | null;
}

/** E.164 for Telnyx (SSOT is 11-digit no `+`; Telnyx wants the leading `+`). */
function toE164(number: string): string {
  const digits = normalizePhone(number);
  return digits.startsWith('+') ? digits : `+${digits}`;
}

/** Pick a MediaRecorder mime the browser actually supports (recording parity). */
function pickRecordingMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch {
      /* ignore */
    }
  }
  return '';
}

export class TelnyxManager implements ICallEngine {
  private client: TelnyxRTC | null = null;
  private call: Call | null = null;
  private line: CallLine | null = null;
  private audioEl: HTMLAudioElement | null = null;

  private readonly eventHandlers = new Set<SipEventHandler>();
  private connState: SipConnectionState = 'disconnected';
  private ready = false;
  private intentDisconnected = false;

  /** Resolver for the in-flight connect() promise (fulfilled on `telnyx.ready`). */
  private readyResolve: (() => void) | null = null;
  private readyReject: ((err: Error) => void) | null = null;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;

  /** No-answer watchdog for the active outbound call. */
  private dialTimer: ReturnType<typeof setTimeout> | null = null;

  /** Guards the reconnect loop against overlap. */
  private reconnecting = false;

  /** Live quality poller (started on answer, stopped on teardown). */
  private quality: TelnyxQualityMonitor | null = null;
  private lastStats: CallStats | null = null;

  // Selected audio devices (Telnyx applies per-call + per-client).
  private inputDeviceId: string | null = null;
  private outputDeviceId: string | null = null;
  private cachedDevices: MediaDeviceInfo[] = [];

  // Client-side manual recording (mic + remote → MediaRecorder → download),
  // parity with the LiveKit and SIP engines.
  private recorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordCtx: AudioContext | null = null;
  private recordingActive = false;
  private recordMime = '';
  /** Resolver for an in-flight stopRecording(), fulfilled from `onstop`. */
  private recordingResolve: ((b: Blob | null) => void) | null = null;

  // DND / blocked / own-number checkers (set by the phone layout — same as SIP).
  private dndChecker: (() => boolean) | null = null;
  private blockedChecker: ((n: string) => boolean) | null = null;
  private ownNumberChecker: ((n: string) => boolean) | null = null;

  // --- Getters -------------------------------------------------------------

  get connectionState(): SipConnectionState {
    return this.connState;
  }

  /** Telnyx has no SIP registration; "registered" == gateway ready to dial. */
  get isRegistered(): boolean {
    return this.ready;
  }

  get activeLines(): CallLine[] {
    return this.line ? [this.line] : [];
  }

  get audioDevices(): MediaDeviceInfo[] {
    return this.cachedDevices;
  }

  get selectedInputDeviceId(): string | null {
    return this.inputDeviceId;
  }

  get selectedOutputDeviceId(): string | null {
    return this.outputDeviceId;
  }

  get isOnline(): boolean {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  }

  /** No SIP failover-server concept in Telnyx (anycast edge handles locality). */
  get currentServer(): ServerInfo | null {
    return null;
  }

  /**
   * Phase 2 single-call engine: dial/answer/hangup/mute/DTMF/hold/recording work;
   * transfer + conference need Telnyx Call Control server-side (a later phase), so
   * they're kept false to DISABLE those controls in the UI.
   */
  get capabilities(): CallEngineCapabilities {
    return {
      hold: true,
      transfer: false,
      attendedTransfer: false,
      conference: false,
      instantConference: false,
      recording: true,
    };
  }

  // --- Events --------------------------------------------------------------

  on(handler: SipEventHandler): () => void {
    this.eventHandlers.add(handler);
    return () => this.eventHandlers.delete(handler);
  }

  private emit(event: SipEvent): void {
    this.eventHandlers.forEach((h) => {
      try {
        h(event);
      } catch (err) {
        console.error('[Telnyx] event handler error', err);
      }
    });
  }

  private setConnState(state: SipConnectionState): void {
    if (this.connState === state) return;
    this.connState = state;
    this.emit({ type: 'connectionStateChanged', state });
  }

  private setLineState(state: CallState, extra?: Partial<CallLine>): void {
    if (!this.line) return;
    this.line = { ...this.line, ...extra, state };
    this.emit({ type: 'callStateChanged', lineId: this.line.id, state });
  }

  // --- Connection lifecycle ------------------------------------------------

  hasActiveCalls(): boolean {
    return this.line !== null;
  }

  getRemoteAudioStream(_lineId: number): MediaStream | null {
    return (this.audioEl?.srcObject as MediaStream | null) ?? null;
  }

  /**
   * Bring up the Telnyx WebRTC gateway connection. Mints a short-lived login
   * token server-side, creates the SDK client, wires events, and resolves once
   * `telnyx.ready` fires (or rejects on timeout / error). The `credentials` arg
   * (SIP-shaped) is ignored — Telnyx auth is the minted token.
   */
  async connect(_credentials: SipCredentials, _preserveActiveCalls = false): Promise<void> {
    this.intentDisconnected = false;
    if (this.ready && this.client) return; // already up
    this.setConnState('connecting');
    await this.bringUpClient();
  }

  /** Create + connect the SDK client with the static SIP credentials. */
  private async bringUpClient(): Promise<void> {
    const creds = await this.fetchLoginCreds();
    if (!creds) {
      this.setConnState('error');
      throw new Error('Telnyx engine not enabled (no login credentials)');
    }

    // One shared hidden <audio> element for remote/early media; the SDK attaches
    // the remote stream to it automatically via `remoteElement`.
    this.ensureAudioElement();

    const client = new TelnyxRTC({
      // Static credential-connection login — required to RECEIVE inbound (on-demand
      // tokens are outbound-only and reject inbound with SIP 403).
      login: creds.login,
      password: creds.password,
      // Keep the WS alive across brief drops; we auto-reconnect on unexpected close.
      keepConnectionAliveOnSocketClose: true,
      // --- Call-setup speed (was ~1s slower than LiveKit) ---
      // trickleIce: send the SDP offer immediately and add ICE candidates as they
      //   arrive, instead of blocking on full gathering (the SDK's `non-trickle`
      //   default cost ~1s before "SDP sent to server"). This is what makes LiveKit
      //   feel instant.
      // prefetchIceCandidates: gather candidates as soon as the client connects, so
      //   they're already warm when the agent dials.
      trickleIce: true,
      prefetchIceCandidates: true,
    });
    if (this.audioEl) client.remoteElement = this.audioEl;
    this.wireClientEvents(client);
    this.client = client;

    await new Promise<void>((resolve, reject) => {
      this.readyResolve = resolve;
      this.readyReject = reject;
      this.readyTimer = setTimeout(() => {
        this.readyReject?.(new Error('Telnyx gateway ready timeout'));
        this.readyResolve = null;
        this.readyReject = null;
      }, READY_TIMEOUT_MS);
      client.connect().catch((err) => {
        reject(err instanceof Error ? err : new Error('Telnyx connect failed'));
      });
    });
  }

  /** Fetch the static WebRTC login credentials from the backend (fail-safe → null). */
  private async fetchLoginCreds(): Promise<{ login: string; password: string } | null> {
    try {
      const res = await apiClient.get<ApiResponse<TelnyxConfigData>>('/telnyx/config');
      const d = res?.data;
      if (d?.enabled && d.login && d.password) return { login: d.login, password: d.password };
    } catch {
      /* not enabled / network hiccup — caller degrades to the prior engine */
    }
    return null;
  }

  private wireClientEvents(client: TelnyxRTC): void {
    client.on(SwEvent.Ready, () => {
      this.ready = true;
      this.reconnecting = false;
      this.clearReadyTimer();
      this.setConnState('registered');
      this.emit({ type: 'registrationStateChanged', isRegistered: true });
      this.readyResolve?.();
      this.readyResolve = null;
      this.readyReject = null;
    });

    client.on(SwEvent.Error, (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Telnyx error';
      this.emit({ type: 'mediaError', error: message });
      // A ready-phase error rejects the pending connect() so the router falls back.
      if (this.readyReject) {
        this.clearReadyTimer();
        this.readyReject(new Error(message));
        this.readyResolve = null;
        this.readyReject = null;
      }
    });

    // Unintended socket close → re-mint a token and reconnect (covers token
    // expiry). Intentional disconnect() suppresses this.
    client.on(SwEvent.SocketClose, () => {
      if (this.intentDisconnected) return;
      // Only self-heal a session that was actually UP and dropped. During the
      // INITIAL connect (ready still false) a socket close must fall through to
      // connect()'s telnyx.error / ready-timeout path — spawning a parallel
      // reconnect here would clear the ready timer and overwrite the pending
      // ready promise, orphaning it and hanging connect() forever. This guard
      // also prevents a nested reconnect while a reconnect attempt is in flight.
      if (!this.ready) return;
      this.ready = false;
      this.setConnState('connecting');
      this.emit({ type: 'registrationStateChanged', isRegistered: false });
      void this.reconnectWithFreshToken();
    });

    client.on(SwEvent.Notification, (n: INotification) => this.handleNotification(n));
  }

  /** Bounded reconnect after an unintended drop, re-minting the login token. */
  private async reconnectWithFreshToken(): Promise<void> {
    if (this.reconnecting || this.intentDisconnected) return;
    this.reconnecting = true;
    for (const delay of RECONNECT_DELAYS_MS) {
      if (this.intentDisconnected) break;
      await new Promise((r) => setTimeout(r, delay));
      try {
        await this.disposeClient();
        await this.bringUpClient(); // resolves on telnyx.ready → flips reconnecting off
        return;
      } catch {
        /* try the next backoff step */
      }
    }
    this.reconnecting = false;
    if (!this.intentDisconnected) {
      this.setConnState('error');
      this.emit({
        type: 'registrationStateChanged',
        isRegistered: false,
        error: 'reconnect failed',
      });
    }
  }

  markIntentDisconnected(): void {
    this.intentDisconnected = true;
  }

  async disconnect(): Promise<void> {
    this.intentDisconnected = true;
    this.teardownCall('disconnect');
    await this.disposeClient();
    this.ready = false;
    this.setConnState('disconnected');
    this.emit({ type: 'registrationStateChanged', isRegistered: false });
  }

  async destroy(): Promise<void> {
    await this.disconnect();
    this.removeAudioElement();
    this.eventHandlers.clear();
  }

  /** Tear down just the SDK client (used by disconnect + reconnect). */
  private async disposeClient(): Promise<void> {
    this.clearReadyTimer();
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      client.off(SwEvent.Ready);
      client.off(SwEvent.Error);
      client.off(SwEvent.Notification);
      client.off(SwEvent.SocketClose);
      await client.disconnect();
    } catch {
      /* ignore */
    }
  }

  // --- Outbound call -------------------------------------------------------

  /**
   * Place an outbound PSTN call directly via the Telnyx WebRTC gateway. State
   * transitions (ringing → active → hangup) arrive as `telnyx.notification`
   * callUpdate events and drive the CallLine.
   */
  async makeCall(number: string, options: MakeCallOptions = {}): Promise<number> {
    if (!this.client || !this.ready) {
      throw new Error('Telnyx engine not connected');
    }
    if (this.line) {
      throw new Error('Telnyx engine supports one call at a time (Phase 2)');
    }

    // Optimistic line so the UI shows dialing immediately.
    this.line = {
      id: TX_LINE_ID,
      state: 'dialing',
      direction: 'outbound',
      remoteNumber: normalizePhone(number),
      startTime: new Date(),
      duration: 0,
      isMuted: false,
      isHeld: false,
      wasAnswered: false,
    };
    this.emit({ type: 'callStateChanged', lineId: TX_LINE_ID, state: 'dialing' });
    void this.logCallStart(number, 'outbound');

    try {
      this.call = this.client.newCall({
        destinationNumber: toE164(number),
        callerNumber: options.callerId ? toE164(options.callerId) : undefined,
        audio: true,
        video: false,
        micId: this.inputDeviceId ?? undefined,
        // Fast setup — send offer immediately, trickle candidates (see client opts).
        trickleIce: true,
      });
    } catch (err) {
      this.teardownCall('dial-failed');
      this.emit({ type: 'mediaError', error: err instanceof Error ? err.message : 'dial failed' });
      throw err;
    }

    // No-answer watchdog: end instead of leaving the UI stuck in `dialing`.
    this.dialTimer = setTimeout(() => this.onDialTimeout(), DIAL_TIMEOUT_MS);
    return TX_LINE_ID;
  }

  // --- Inbound -------------------------------------------------------------

  /**
   * Handle a Telnyx callUpdate. Single-call model: the first inbound call rings;
   * a second inbound while busy is declined; all other updates drive the active
   * call's state.
   */
  private handleNotification(n: INotification): void {
    if (n.type !== NOTIFICATION_TYPE.callUpdate || !n.call) {
      if (n.type === NOTIFICATION_TYPE.userMediaError) {
        this.emit({ type: 'mediaError', error: 'microphone/permissions error' });
      }
      return;
    }
    const call = n.call;

    // A different call than the one we're tracking.
    if (this.call && call.id !== this.call.id) {
      // Busy: decline any newcomer inbound so the caller isn't left hanging.
      if (call.direction === 'inbound' && !this.isTerminal(call.state)) {
        void call.hangup().catch(() => {});
      }
      return;
    }

    // Brand-new inbound call → ring it.
    if (!this.call && !this.line && call.direction === 'inbound' && !this.isTerminal(call.state)) {
      this.startInbound(call);
      return;
    }

    if (this.call && call.id === this.call.id) {
      this.applyCallState(call.state);
    }
  }

  private startInbound(call: Call): void {
    this.call = call;
    const caller = normalizePhone(call.options?.remoteCallerNumber ?? '');
    this.line = {
      id: TX_LINE_ID,
      state: 'ringing',
      direction: 'inbound',
      remoteNumber: caller,
      remoteName: call.options?.remoteCallerName,
      startTime: new Date(),
      duration: 0,
      isMuted: false,
      isHeld: false,
      wasAnswered: false,
    };
    void this.logCallStart(caller, 'inbound');
    this.emit({
      type: 'incomingCall',
      call: {
        lineId: TX_LINE_ID,
        callerNumber: caller,
        callerName: call.options?.remoteCallerName,
        timestamp: new Date(),
      },
    });
    // Audible ring (same service the SIP.js/LiveKit inbound paths use). Stopped on
    // answer and on any teardown.
    callAudioService.playRingtone();
  }

  /** Map a Telnyx call.state string onto the CallLine / teardown lifecycle. */
  private applyCallState(state: string): void {
    if (!this.line) return;
    switch (state) {
      case 'active':
        if (!this.line.wasAnswered) {
          this.clearDialTimer();
          callAudioService.stopRingtone();
          this.setLineState('established', {
            answerTime: new Date(),
            wasAnswered: true,
            isHeld: false,
          });
          this.startQualityMonitor();
          void this.logCallAnswer();
        } else if (this.line.isHeld || this.line.state === 'held') {
          // Resumed from hold.
          this.setLineState('established', { isHeld: false });
        }
        break;
      case 'held':
        this.setLineState('held', { isHeld: true });
        break;
      case 'ringing':
      case 'early':
        // Outbound ringback (remote stream is auto-attached to audioEl). Keep the
        // line visibly ringing.
        if (this.line.direction === 'outbound' && this.line.state === 'dialing') {
          this.setLineState('ringing');
        }
        break;
      case 'hangup':
      case 'destroy':
      case 'purge':
        this.teardownCall('remote-hangup');
        break;
      default:
        break;
    }
  }

  private isTerminal(state: string): boolean {
    return state === 'hangup' || state === 'destroy' || state === 'purge';
  }

  // --- Active-call controls ------------------------------------------------

  async answerCall(_lineId: number): Promise<void> {
    if (!this.call) return;
    callAudioService.stopRingtone();
    try {
      await this.call.answer();
    } catch (err) {
      this.emit({
        type: 'mediaError',
        error: err instanceof Error ? err.message : 'answer failed',
      });
    }
  }

  async rejectCall(_lineId: number): Promise<void> {
    const call = this.call;
    this.teardownCall('rejected');
    try {
      await call?.hangup();
    } catch {
      /* ignore */
    }
  }

  async endCall(_lineId: number): Promise<void> {
    const call = this.call;
    this.teardownCall('local-hangup');
    try {
      await call?.hangup();
    } catch {
      /* ignore */
    }
  }

  async holdCall(_lineId: number): Promise<void> {
    if (!this.call || !this.line) return;
    try {
      await this.call.hold();
      this.setLineState('held', { isHeld: true });
    } catch (err) {
      this.emit({ type: 'mediaError', error: err instanceof Error ? err.message : 'hold failed' });
    }
  }

  async unholdCall(_lineId: number): Promise<void> {
    if (!this.call || !this.line) return;
    try {
      await this.call.unhold();
      this.setLineState('established', { isHeld: false });
    } catch (err) {
      this.emit({
        type: 'mediaError',
        error: err instanceof Error ? err.message : 'unhold failed',
      });
    }
  }

  muteCall(_lineId: number): void {
    if (!this.call || !this.line) return;
    this.call.muteAudio();
    this.line = { ...this.line, isMuted: true };
  }

  unmuteCall(_lineId: number): void {
    if (!this.call || !this.line) return;
    this.call.unmuteAudio();
    this.line = { ...this.line, isMuted: false };
  }

  sendDTMF(_lineId: number, tone: DTMFTone): void {
    if (!this.call) return;
    this.call.dtmf(tone);
  }

  async switchCalls(): Promise<number | null> {
    // Single-line engine (Phase 2) — nothing to switch to.
    return this.line ? this.line.id : null;
  }

  getLineState(lineId: number): CallLine | undefined {
    return this.line && this.line.id === lineId ? this.line : undefined;
  }

  getAllLines(): CallLine[] {
    return this.line ? [this.line] : [];
  }

  // --- Teardown ------------------------------------------------------------

  /** End the current call (if any), clean up media, and emit `callEnded` once. */
  private teardownCall(reason: string): void {
    if (!this.line && !this.call) return;
    this.clearDialTimer();
    callAudioService.stopRingtone();
    // Finalize any in-progress recording so the UI auto-downloads it (parity).
    this.finalizeRecording();
    if (this.quality) {
      this.quality.stop();
      this.quality = null;
    }
    this.lastStats = null;
    const line = this.line;
    this.line = null;
    this.call = null;

    if (line) {
      if (line.callRecordId != null) void this.logCallEnd(line, reason);
      this.emit({ type: 'callEnded', lineId: line.id, reason });
    }
  }

  private clearDialTimer(): void {
    if (this.dialTimer) {
      clearTimeout(this.dialTimer);
      this.dialTimer = null;
    }
  }

  /** Watchdog fire: PSTN never answered — end the call. */
  private onDialTimeout(): void {
    if (!this.line || this.line.wasAnswered) return;
    const call = this.call;
    this.teardownCall('no-answer');
    void call?.hangup().catch(() => {});
  }

  // --- Quality -------------------------------------------------------------

  private startQualityMonitor(): void {
    if (this.quality || !this.call) return;
    this.quality = new TelnyxQualityMonitor(
      () => this.call?.peer?.instance ?? null,
      (stats) => this.reportStats(stats)
    );
    this.quality.start();
  }

  private reportStats(stats: CallStats): void {
    this.lastStats = stats;
    const state = this.line?.state;
    // Suppress scoring while held (no media flows → false "poor connection").
    if (state === 'held' || state === 'holding') return;
    if (state === 'established' && this.line) {
      this.emit({ type: 'callStatsUpdate', lineId: this.line.id, stats });
    }
  }

  /** Latest live quality snapshot (polled while answered). */
  async getCallStats(_lineId: number): Promise<CallStats | null> {
    return this.lastStats;
  }

  // --- Audio devices -------------------------------------------------------

  async enumerateAudioDevices(): Promise<MediaDeviceInfo[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    const audio = devices.filter((d) => d.kind === 'audioinput' || d.kind === 'audiooutput');
    this.cachedDevices = audio;
    this.emit({ type: 'audioDevicesChanged', devices: audio });
    return audio;
  }

  async setAudioInputDevice(deviceId: string): Promise<void> {
    this.inputDeviceId = deviceId;
    // Set at the client level too, so calls answered later (inbound) use it.
    if (this.client) {
      try {
        this.client.micId = deviceId;
      } catch {
        /* best-effort */
      }
    }
    if (this.call) {
      try {
        await this.call.setAudioInDevice(deviceId);
      } catch {
        /* best-effort */
      }
    }
    this.emit({ type: 'audioInputChanged', deviceId });
  }

  async setAudioOutputDevice(deviceId: string): Promise<void> {
    this.outputDeviceId = deviceId;
    if (this.client) {
      try {
        this.client.speaker = deviceId;
      } catch {
        /* best-effort */
      }
    }
    if (this.audioEl && 'setSinkId' in this.audioEl) {
      try {
        await (
          this.audioEl as HTMLAudioElement & { setSinkId(id: string): Promise<void> }
        ).setSinkId(deviceId);
      } catch {
        /* best-effort */
      }
    }
    this.emit({ type: 'audioOutputChanged', deviceId });
  }

  // --- Client-side recording (mic + remote → MediaRecorder → download) ------

  async startRecording(_lineId: number): Promise<void> {
    if (this.recordingActive) return;
    if (!this.call || !this.line) throw new Error('Telnyx: no active call to record');
    const local = this.call.localStream;
    const remote = this.call.remoteStream;
    if (typeof AudioContext === 'undefined' || typeof MediaRecorder === 'undefined') {
      throw new Error('Recording not supported in this browser');
    }
    try {
      const ctx = new AudioContext();
      await ctx.resume().catch(() => {});
      const dest = ctx.createMediaStreamDestination();
      if (local && local.getAudioTracks().length) ctx.createMediaStreamSource(local).connect(dest);
      if (remote && remote.getAudioTracks().length)
        ctx.createMediaStreamSource(remote).connect(dest);

      this.recordMime = pickRecordingMime();
      const rec = this.recordMime
        ? new MediaRecorder(dest.stream, { mimeType: this.recordMime })
        : new MediaRecorder(dest.stream);
      this.recordedChunks = [];
      rec.ondataavailable = (e: BlobEvent) => {
        if (e.data && e.data.size > 0) this.recordedChunks.push(e.data);
      };
      // Build/emit the blob from `onstop` — NOT synchronously after stop() —
      // because MediaRecorder flushes its final chunk asynchronously; reading
      // `recordedChunks` before `onstop` would drop the last <1s of audio.
      rec.onstop = () => this.handleRecorderStop();
      rec.start(1000);

      this.recordCtx = ctx;
      this.recorder = rec;
      this.recordingActive = true;
      if (this.line) this.line = { ...this.line, isRecording: true };
      this.emit({ type: 'recordingStarted', lineId: TX_LINE_ID });
    } catch (err) {
      this.resetRecordingState();
      throw err instanceof Error ? err : new Error('recording failed to start');
    }
  }

  async stopRecording(_lineId: number): Promise<Blob | null> {
    if (!this.recordingActive || !this.recorder) return null;
    // Resolve once `onstop` has assembled the blob (so the final chunk is included).
    return new Promise<Blob | null>((resolve) => {
      this.recordingResolve = resolve;
      try {
        if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
        else this.handleRecorderStop();
      } catch {
        this.handleRecorderStop();
      }
    });
  }

  isRecording(_lineId: number): boolean {
    return this.recordingActive;
  }

  /**
   * Teardown hook: stop an in-progress recording so `onstop` assembles the blob
   * and emits `recordingStopped` for auto-download. Fire-and-forget (teardown is
   * synchronous); the emit happens on the async stop.
   */
  private finalizeRecording(): void {
    if (!this.recordingActive || !this.recorder) return;
    try {
      if (this.recorder.state !== 'inactive') this.recorder.stop();
      else this.handleRecorderStop();
    } catch {
      this.handleRecorderStop();
    }
  }

  /**
   * Assemble the blob from captured chunks, emit `recordingStopped` (UI auto-
   * downloads), resolve any pending stopRecording(), and reset state. Runs once
   * per recording — guarded against the stop()+teardown double-fire.
   */
  private handleRecorderStop(): void {
    if (!this.recordingActive && !this.recorder) {
      this.recordingResolve?.(null);
      this.recordingResolve = null;
      return;
    }
    const chunks = this.recordedChunks;
    const mime = this.recordMime || 'audio/webm';
    const blob = chunks.length ? new Blob(chunks, { type: mime }) : null;
    // Reset BEFORE emitting so a re-entrant call can't double-emit.
    this.resetRecordingState();
    const finalBlob = blob && blob.size > 0 ? blob : null;
    if (finalBlob)
      this.emit({ type: 'recordingStopped', lineId: TX_LINE_ID, recording: finalBlob });
    this.recordingResolve?.(finalBlob);
    this.recordingResolve = null;
  }

  /** Drop all recorder resources without emitting (error/reset path). */
  private resetRecordingState(): void {
    if (this.recorder) {
      this.recorder.ondataavailable = null;
      this.recorder.onstop = null;
      this.recorder = null;
    }
    this.recordedChunks = [];
    if (this.recordCtx) {
      try {
        void this.recordCtx.close();
      } catch {
        /* ignore */
      }
      this.recordCtx = null;
    }
    this.recordingActive = false;
    if (this.line?.isRecording) this.line = { ...this.line, isRecording: false };
  }

  // --- Deferred: transfer + conference (Telnyx Call Control — later phase) ---

  async transferCall(_lineId: number, _target: string): Promise<void> {
    throw this.notReady('blind transfer');
  }

  async startAttendedTransfer(_lineId: number, _target: string): Promise<number> {
    throw this.notReady('attended transfer');
  }

  async completeAttendedTransfer(_consultLineId: number): Promise<void> {
    throw this.notReady('attended transfer');
  }

  async cancelAttendedTransfer(_consultLineId: number): Promise<void> {
    throw this.notReady('attended transfer');
  }

  getAttendedTransferState(): { originalLineId: number; consultLineId: number } | null {
    return null;
  }

  async mergeLines(_lineId1: number, _lineId2: number): Promise<void> {
    throw this.notReady('conference');
  }

  async splitConference(_lineIdToKeep: number): Promise<void> {
    throw this.notReady('conference');
  }

  isInConference(_lineId: number): boolean {
    return false;
  }

  getConferencedLines(): number[] {
    return [];
  }

  async addConferenceParty(_number: string): Promise<void> {
    throw this.notReady('conference');
  }

  // --- Checkers / failover -------------------------------------------------

  setBackupServer(_uri: string): void {
    /* no SIP failover server in Telnyx */
  }

  setDndChecker(checker: (() => boolean) | null): void {
    this.dndChecker = checker;
  }

  setBlockedChecker(checker: ((n: string) => boolean) | null): void {
    this.blockedChecker = checker;
  }

  setOwnNumberChecker(checker: ((n: string) => boolean) | null): void {
    this.ownNumberChecker = checker;
  }

  isDndEnabled(): boolean {
    return this.dndChecker ? this.dndChecker() : false;
  }

  isNumberBlocked(n: string): boolean {
    return this.blockedChecker ? this.blockedChecker(n) : false;
  }

  isOwnNumber(n: string): boolean {
    return this.ownNumberChecker ? this.ownNumberChecker(n) : false;
  }

  // --- Call logging (reuses the SIP/LiveKit engines' callsService verbatim) --

  private async logCallStart(
    number: string,
    direction: 'inbound' | 'outbound' = 'outbound'
  ): Promise<void> {
    try {
      const call = await callsService.createCall({
        callee: normalizePhone(number),
        direction,
        startTime: new Date().toISOString(),
      });
      if (this.line) this.line = { ...this.line, callRecordId: call.id };
    } catch (err) {
      console.warn('[Telnyx] logCallStart failed', err);
    }
  }

  private async logCallAnswer(): Promise<void> {
    const id = this.line?.callRecordId;
    if (id == null) return;
    try {
      await callsService.updateCall(id, {
        answerTime: new Date().toISOString(),
        status: 'answered',
      });
    } catch (err) {
      console.warn('[Telnyx] logCallAnswer failed', err);
    }
  }

  private async logCallEnd(line: CallLine, reason: string): Promise<void> {
    if (line.callRecordId == null) return;
    const now = Date.now();
    const wasAnswered = line.wasAnswered === true;
    const ringTime = line.startTime
      ? Math.floor(((line.answerTime?.getTime() ?? now) - line.startTime.getTime()) / 1000)
      : 0;
    const duration =
      wasAnswered && line.answerTime ? Math.floor((now - line.answerTime.getTime()) / 1000) : 0;
    const status = wasAnswered ? CallStatus.COMPLETED : getUnansweredStatus(line.direction);
    try {
      await callsService.updateCall(line.callRecordId, {
        endTime: new Date().toISOString(),
        duration,
        ringTime,
        status,
        reasonText: reason,
      });
    } catch (err) {
      console.warn('[Telnyx] logCallEnd failed', err);
    }
  }

  // --- helpers -------------------------------------------------------------

  private ensureAudioElement(): void {
    if (this.audioEl || typeof document === 'undefined') return;
    const el = document.createElement('audio');
    el.autoplay = true;
    el.hidden = true;
    document.body.appendChild(el);
    this.audioEl = el;
  }

  private removeAudioElement(): void {
    if (!this.audioEl) return;
    try {
      this.audioEl.pause();
      this.audioEl.srcObject = null;
      this.audioEl.remove();
    } catch {
      /* ignore */
    }
    this.audioEl = null;
  }

  private clearReadyTimer(): void {
    if (this.readyTimer) {
      clearTimeout(this.readyTimer);
      this.readyTimer = null;
    }
  }

  private notReady(feature: string): Error {
    return new Error(
      `Telnyx: ${feature} is not available yet (needs Telnyx Call Control — later phase)`
    );
  }
}

// ============================================================================
// Singleton — persisted on globalThis so it survives Next.js Fast Refresh
// (same pattern as sipManager / livekitManager), preventing duplicate engines.
// ============================================================================

const TX_KEY = '__bitnex_telnyxManager';

function getTelnyxManager(): TelnyxManager {
  if (typeof globalThis !== 'undefined' && (globalThis as Record<string, unknown>)[TX_KEY]) {
    return (globalThis as Record<string, unknown>)[TX_KEY] as TelnyxManager;
  }
  const instance = new TelnyxManager();
  if (typeof globalThis !== 'undefined') {
    (globalThis as Record<string, unknown>)[TX_KEY] = instance;
  }
  return instance;
}

export const telnyxManager = getTelnyxManager();
