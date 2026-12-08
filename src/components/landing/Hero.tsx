'use client';

import { motion, useScroll, useTransform } from 'framer-motion';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { FiArrowRight, FiMessageSquare, FiMic, FiPhoneCall, FiPhoneIncoming } from 'react-icons/fi';
import { HiSparkles } from 'react-icons/hi2';
import { useConfetti } from './ConfettiBurst';
import MagneticButton from './MagneticButton';

interface ActivityEvent {
  id: number;
  channel: 'sip' | 'whatsapp' | 'ai' | 'recording' | 'sms';
  title: string;
  meta: string;
}

const events: ActivityEvent[] = [
  { id: 1, channel: 'whatsapp', title: 'WhatsApp call · inbound', meta: 'connected · 00:42' },
  { id: 2, channel: 'ai', title: 'AI agent qualified lead', meta: 'transferring to Jordan…' },
  {
    id: 3,
    channel: 'sms',
    title: 'SMS campaign · 847 / 1,000 sent',
    meta: '95% delivered · 32 / sec',
  },
  { id: 4, channel: 'sip', title: 'Call · international', meta: '4m 32s · 99% audio' },
  {
    id: 5,
    channel: 'recording',
    title: 'WhatsApp recording stored',
    meta: 'transcript ready · 1.2 MB',
  },
];

const channelStyle: Record<
  ActivityEvent['channel'],
  { ring: string; icon: React.ReactNode; label: string }
> = {
  sip: {
    ring: 'shadow-[0_0_0_3px_rgba(59,130,246,0.18)] bg-[var(--primary-600)]/15 text-[var(--primary-600)]',
    icon: <FiPhoneCall size={14} />,
    label: 'Calls',
  },
  whatsapp: {
    ring: 'shadow-[0_0_0_3px_rgba(37,211,102,0.22)] bg-[#25D366]/15 text-[#128c7e] dark:text-[#25D366]',
    icon: <FaWhatsapp size={14} />,
    label: 'WhatsApp',
  },
  ai: {
    ring: 'shadow-[0_0_0_3px_rgba(139,92,246,0.22)] bg-[#8b5cf6]/15 text-[#7c3aed] dark:text-[#a78bfa]',
    icon: <HiSparkles size={14} />,
    label: 'AI',
  },
  recording: {
    ring: 'shadow-[0_0_0_3px_rgba(20,184,166,0.18)] bg-[var(--accent-500)]/15 text-[var(--accent-600)]',
    icon: <FiMic size={14} />,
    label: 'Rec',
  },
  sms: {
    ring: 'shadow-[0_0_0_3px_rgba(245,158,11,0.22)] bg-amber-500/15 text-amber-600',
    icon: <FiMessageSquare size={14} />,
    label: 'SMS',
  },
};

function Waveform() {
  const bars = Array.from({ length: 36 }, (_, i) => i);
  return (
    <div className="relative flex h-14 items-end gap-[2px]">
      <style>
        {`@keyframes nx-wave {
          0%   { transform: scaleY(0.55); }
          20%  { transform: scaleY(1); }
          40%  { transform: scaleY(0.7); }
          60%  { transform: scaleY(0.95); }
          80%  { transform: scaleY(0.6); }
          100% { transform: scaleY(0.85); }
        }`}
      </style>
      {bars.map((i) => (
        <span
          key={i}
          className="block w-[3px] flex-1 rounded-full bg-gradient-to-t from-[#128c7e] to-[#25D366]"
          style={{
            height: '100%',
            transformOrigin: 'bottom',
            animation: `nx-wave ${(2.8 + (i % 6) * 0.3).toFixed(2)}s ease-in-out ${(i * 0.09).toFixed(2)}s infinite alternate`,
            willChange: 'transform',
          }}
        />
      ))}
    </div>
  );
}

function ActivityTicker() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 2200);
    return () => clearInterval(id);
  }, []);
  const visible = [0, 1].map((offset) => events[(tick + offset) % events.length]);

  return (
    <div className="space-y-2">
      {visible.map((evt, idx) => {
        const s = channelStyle[evt.channel];
        return (
          <motion.div
            key={`${evt.id}-${tick}-${idx}`}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut', delay: idx * 0.06 }}
            className="flex items-center gap-2.5 rounded-xl bg-slate-50/80 p-2.5 dark:bg-white/5"
          >
            <span
              className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full ${s.ring}`}
            >
              {s.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {evt.title}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">{evt.meta}</p>
            </div>
            <span className="rounded-full border border-slate-200/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-400">
              {s.label}
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}

function SoftphoneMockup() {
  return (
    <div className="relative w-full max-w-[520px]">
      {/* Ambient glow behind card */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.5, 0.85, 0.5], scale: [0.95, 1.05, 0.95] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -inset-8 -z-10 rounded-[3rem] bg-gradient-to-br from-[var(--primary-600)]/20 via-[#25D366]/15 to-[#8b5cf6]/20 blur-3xl"
      />

      {/* Main softphone */}
      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
        className="relative z-10 w-full rounded-3xl border border-white/40 bg-white/80 p-5 shadow-2xl shadow-blue-500/30 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/70"
      >
        {/* Header bar */}
        <div className="flex items-center justify-between border-b border-slate-200/60 pb-3 dark:border-white/10">
          <div className="flex items-center gap-2">
            <span className="relative inline-flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
            </span>
            <span className="text-xs font-bold uppercase tracking-widest text-slate-700 dark:text-slate-200">
              Nuxcall · all channels live
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary-600)]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#25D366]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#8b5cf6]" />
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-500)]" />
          </div>
        </div>

        {/* Active call card */}
        <div className="mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-[#25D366]/10 via-[#128c7e]/10 to-transparent p-4 ring-1 ring-[#25D366]/30">
          <div className="flex items-center gap-3">
            <div className="relative">
              <span className="absolute inset-0 -m-1 animate-ping rounded-full bg-[#25D366]/40" />
              <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#25D366] to-[#128c7e] text-white shadow-lg shadow-[#25D366]/40">
                <FiPhoneIncoming size={20} />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                WhatsApp call · incoming
              </p>
              <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                Sarah · Brightline
              </p>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-[#25D366]/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#128c7e] dark:text-[#25D366]">
              <FaWhatsapp size={10} /> WA
            </span>
          </div>
          <div className="mt-3">
            <Waveform />
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span className="font-mono">02:14 · recording</span>
            <span className="font-semibold text-[#128c7e] dark:text-[#25D366]">HD audio</span>
          </div>
        </div>

        {/* Activity ticker */}
        <div className="mt-4">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Live across channels
          </p>
          <ActivityTicker />
        </div>

        {/* Footer stats */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
          <div className="text-center">
            <p className="text-base font-bold text-slate-900 dark:text-white">99.9%</p>
            <p className="text-[9px] uppercase tracking-wider text-slate-500">Uptime</p>
          </div>
          <div className="border-x border-slate-200/60 text-center dark:border-white/10">
            <p className="text-base font-bold text-slate-900 dark:text-white">&lt;200ms</p>
            <p className="text-[9px] uppercase tracking-wider text-slate-500">Setup</p>
          </div>
          <div className="text-center">
            <p className="text-base font-bold text-slate-900 dark:text-white">4</p>
            <p className="text-[9px] uppercase tracking-wider text-slate-500">Channels</p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

const headlineWords = ['Voice.', 'WhatsApp.', 'AI', 'agents.', 'SMS.'];

export default function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const mockupY = useTransform(scrollYProgress, [0, 1], [0, -120]);
  const mockupScale = useTransform(scrollYProgress, [0, 1], [1, 0.92]);
  const mockupOpacity = useTransform(scrollYProgress, [0, 0.6, 1], [1, 1, 0.4]);
  const { fire } = useConfetti();

  return (
    <section ref={sectionRef} className="relative overflow-hidden">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-12 px-6 pb-16 pt-14 sm:pb-24 sm:pt-20 lg:flex-row lg:items-center lg:px-10 lg:pb-32 lg:pt-32">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="relative z-10 flex w-full flex-1 flex-col gap-7 text-center lg:text-left"
        >
          <span className="inline-flex w-fit items-center gap-2 self-center rounded-full border border-blue-100/70 bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-[var(--primary-600)] shadow-sm shadow-blue-500/10 backdrop-blur lg:self-start dark:border-white/10 dark:bg-white/10">
            <span className="relative inline-flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--primary-600)] opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--primary-600)]" />
            </span>
            Multi-channel dialer for revenue teams
          </span>

          <h1 className="text-5xl font-bold leading-[0.95] tracking-tight text-slate-900 dark:text-white sm:text-6xl lg:text-7xl xl:text-[5.5rem]">
            {headlineWords.map((word, i) => (
              <motion.span
                key={word}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: 'easeOut', delay: 0.1 + i * 0.08 }}
                className="mr-3 inline-block"
              >
                {word}
              </motion.span>
            ))}
            <br />
            <motion.span
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: 'easeOut', delay: 0.5 }}
              className="inline-block bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent"
              style={{ backgroundSize: '200% 100%' }}
            >
              <motion.span
                animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
                transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
                className="inline-block bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent"
                style={{ backgroundSize: '200% 100%' }}
              >
                One softphone.
              </motion.span>
            </motion.span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut', delay: 0.7 }}
            className="max-w-xl text-lg text-slate-600 dark:text-slate-300 sm:text-xl"
          >
            Voice calls. WhatsApp Business calls, messages, and recordings. A fully functional AI
            auto-dialer that qualifies leads and warm-transfers to a human. All in one softphone.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut', delay: 0.85 }}
            className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center lg:justify-start"
          >
            <MagneticButton className="w-full sm:w-auto" strength={14}>
              <Link
                href="/signup/start"
                onClick={(e) => fire(e.clientX, e.clientY)}
                className="group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[var(--primary-600)] via-[var(--primary-600)] to-[var(--primary-700)] px-8 py-4 text-base font-bold text-white shadow-2xl shadow-blue-500/40 transition hover:scale-[1.04] sm:w-auto"
              >
                <span className="relative z-10">Start Free Trial</span>
                <FiArrowRight className="relative z-10 transition-transform group-hover:translate-x-1" />
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              </Link>
            </MagneticButton>
            <MagneticButton className="w-full sm:w-auto" strength={10}>
              <Link
                href="#channels"
                className="inline-flex w-full items-center justify-center rounded-full border border-slate-200/80 bg-white/60 px-8 py-4 text-base font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:border-transparent hover:bg-slate-100 dark:border-white/20 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 sm:w-auto"
              >
                Explore channels
              </Link>
            </MagneticButton>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 1.0 }}
            className="flex flex-wrap justify-center gap-2 lg:justify-start"
          >
            {[
              {
                label: 'Voice / Calls',
                color:
                  'text-[var(--primary-600)] border-[var(--primary-600)]/30 bg-[var(--primary-600)]/5',
              },
              {
                label: 'WhatsApp',
                color: 'text-[#128c7e] dark:text-[#25D366] border-[#25D366]/40 bg-[#25D366]/5',
              },
              {
                label: 'AI Auto-Dialer',
                color: 'text-[#7c3aed] dark:text-[#a78bfa] border-[#8b5cf6]/40 bg-[#8b5cf6]/5',
              },
              {
                label: 'Bulk SMS',
                color: 'text-amber-600 dark:text-amber-400 border-amber-500/40 bg-amber-500/5',
              },
              {
                label: 'Call Recording',
                color:
                  'text-[var(--accent-600)] border-[var(--accent-500)]/40 bg-[var(--accent-500)]/5',
              },
            ].map((b) => (
              <span
                key={b.label}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${b.color}`}
              >
                {b.label}
              </span>
            ))}
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.9, ease: 'easeOut', delay: 0.3 }}
          style={{ y: mockupY, scale: mockupScale, opacity: mockupOpacity }}
          className="relative z-10 flex w-full flex-1 items-center justify-center"
        >
          <SoftphoneMockup />
        </motion.div>
      </div>
    </section>
  );
}
