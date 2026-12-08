/**
 * Telnyx Quality Monitor — the Telnyx engine's equivalent of LiveKitQualityMonitor
 * / SipQualityManager.
 *
 * Polls the active call's underlying `RTCPeerConnection` (exposed by the Telnyx
 * WebRTC SDK as `call.peer.instance`) on a fixed interval, computes a `CallStats`
 * snapshot using the SHARED MOS math (`lib/call/mos`), and hands it back through a
 * callback. TelnyxCallEngine forwards that as a `callStatsUpdate` event — the exact
 * event the SIP and LiveKit engines emit — so the existing MOS pill, "poor
 * connection" banner and signal bars light up for Telnyx calls with no UI changes
 * and scores directly comparable to the other engines.
 *
 * Scope: measurement only. It never touches call control — a stats hiccup is
 * swallowed, never surfaced as a call failure.
 *
 * @module lib/telnyx/telnyx-quality
 */

import type { CallStats } from '../sip/types';
import { calculateMOS } from '../call/mos';

/** Poll cadence — matches the LiveKit monitor and the SIP ~2s. */
const DEFAULT_POLL_MS = 2000;

export class TelnyxQualityMonitor {
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Previous cumulative counters, for delta-based packet-loss (as SIP/LiveKit do). */
  private prev: { packetsReceived: number; packetsLost: number } | null = null;

  constructor(
    private readonly getPc: () => RTCPeerConnection | null,
    private readonly onStats: (stats: CallStats) => void,
    private readonly pollMs: number = DEFAULT_POLL_MS
  ) {}

  /** Begin polling. First sample fires almost immediately so quality shows fast. */
  start(): void {
    if (this.timer) return;
    setTimeout(() => void this.poll(), 150);
    this.timer = setInterval(() => void this.poll(), this.pollMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.prev = null;
  }

  /** Worst-case snapshot when the browser is offline (mirrors SIP/LiveKit behavior). */
  private offlineStats(): CallStats {
    return {
      packetsReceived: 0,
      packetsSent: 0,
      bytesReceived: 0,
      bytesSent: 0,
      jitter: 100,
      roundTripTime: 1000,
      packetLoss: 100,
      mosScore: 1.0,
      timestamp: new Date(),
    };
  }

  private async poll(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.onStats(this.offlineStats());
        return;
      }
      const pc = this.getPc();
      if (!pc) return;

      const report = await pc.getStats();

      // Pull the audio inbound-rtp (receive), outbound-rtp (send), and the RTT
      // from either remote-inbound-rtp or the selected candidate-pair.
      let packetsReceived = 0;
      let packetsLostTotal = 0;
      let bytesReceived = 0;
      let jitterMs = 0;
      let packetsSent = 0;
      let bytesSent = 0;
      let rttMs = 0;

      report.forEach((s) => {
        const stat = s as Record<string, unknown> & {
          type: string;
          kind?: string;
          mediaType?: string;
        };
        const isAudio = stat.kind === 'audio' || stat.mediaType === 'audio';
        if (stat.type === 'inbound-rtp' && isAudio) {
          packetsReceived = (stat.packetsReceived as number) ?? packetsReceived;
          packetsLostTotal = (stat.packetsLost as number) ?? packetsLostTotal;
          bytesReceived = (stat.bytesReceived as number) ?? bytesReceived;
          // RTCStats convention: jitter is in seconds → ms.
          jitterMs = ((stat.jitter as number) ?? 0) * 1000;
        } else if (stat.type === 'outbound-rtp' && isAudio) {
          packetsSent = (stat.packetsSent as number) ?? packetsSent;
          bytesSent = (stat.bytesSent as number) ?? bytesSent;
        } else if (stat.type === 'remote-inbound-rtp' && isAudio) {
          if (typeof stat.roundTripTime === 'number') rttMs = (stat.roundTripTime as number) * 1000;
        } else if (stat.type === 'candidate-pair' && stat.nominated && rttMs === 0) {
          if (typeof stat.currentRoundTripTime === 'number') {
            rttMs = (stat.currentRoundTripTime as number) * 1000;
          }
        }
      });

      // Delta-based loss over the interval — same method the SIP/LiveKit engines
      // use, so a momentary early-call spike doesn't dominate the whole-call avg.
      let packetLoss = 0;
      if (this.prev) {
        const dRecv = packetsReceived - this.prev.packetsReceived;
        const dLost = packetsLostTotal - this.prev.packetsLost;
        const total = dRecv + dLost;
        if (total > 0) packetLoss = (dLost / total) * 100;
      }
      this.prev = { packetsReceived, packetsLost: packetsLostTotal };

      const mosScore = calculateMOS(jitterMs, packetLoss, rttMs);
      this.onStats({
        packetsReceived,
        packetsSent,
        bytesReceived,
        bytesSent,
        jitter: jitterMs,
        roundTripTime: rttMs,
        packetLoss,
        mosScore,
        timestamp: new Date(),
      });
    } catch {
      // Quality is a hint — never disrupt the call over a stats read.
    }
  }
}
