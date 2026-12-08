'use client';

import { motion } from 'framer-motion';
import { FaWhatsapp } from 'react-icons/fa';
import { FiMessageSquare, FiMic, FiPhoneCall } from 'react-icons/fi';
import { HiSparkles } from 'react-icons/hi2';
import TiltCard from './TiltCard';

const channels = [
  {
    icon: FiPhoneCall,
    name: 'Voice',
    sub: 'Calls',
    headline: 'Carrier-grade voice',
    body: 'Direct carrier trunking, HD codec, sub-200ms call setup. The same telephony that runs your call center, with the latency-sensitive bits tuned for poor networks.',
    accent: 'from-[var(--primary-600)] via-[var(--primary-500)] to-[var(--primary-700)]',
    chip: 'border-[var(--primary-600)]/40 bg-[var(--primary-600)]/10 text-[var(--primary-600)]',
    iconWrap: 'from-[var(--primary-600)] to-[var(--primary-700)] shadow-blue-500/40',
    glow: 'rgba(59,130,246,0.45)',
    delay: 0,
  },
  {
    icon: FaWhatsapp,
    name: 'WhatsApp',
    sub: 'Business',
    headline: 'Where customers answer',
    body: '1.5B+ active users worldwide. Inbound + outbound calls, two-way messaging, templates, recording — all natively wired into the same softphone as your calls.',
    accent: 'from-[#25D366] via-[#128c7e] to-[#075e54]',
    chip: 'border-[#25D366]/40 bg-[#25D366]/10 text-[#128c7e] dark:text-[#25D366]',
    iconWrap: 'from-[#25D366] to-[#128c7e] shadow-[#25D366]/40',
    glow: 'rgba(37,211,102,0.45)',
    delay: 0.08,
  },
  {
    icon: HiSparkles,
    name: 'AI Agent',
    sub: 'Voice AI',
    headline: 'Always-on outreach',
    body: 'Spin up an AI agent that dials your list, qualifies in real time, and warm-transfers on intent. Voicemail-aware, multi-language, DNC-aware out of the box.',
    accent: 'from-[#8b5cf6] via-[#7c3aed] to-[#6d28d9]',
    chip: 'border-[#8b5cf6]/40 bg-[#8b5cf6]/10 text-[#7c3aed] dark:text-[#a78bfa]',
    iconWrap: 'from-[#8b5cf6] to-[#6d28d9] shadow-[#8b5cf6]/40',
    glow: 'rgba(139,92,246,0.45)',
    delay: 0.16,
  },
  {
    icon: FiMic,
    name: 'Recording',
    sub: 'Compliance',
    headline: 'Every call, captured',
    body: 'Calls and WhatsApp recordings stored encrypted, searchable transcripts, per-organization retention rules. Built for QA, training, and dispute resolution.',
    accent: 'from-[var(--accent-500)] via-[var(--accent-600)] to-emerald-700',
    chip: 'border-[var(--accent-500)]/40 bg-[var(--accent-500)]/10 text-[var(--accent-600)]',
    iconWrap: 'from-[var(--accent-500)] to-[var(--accent-600)] shadow-emerald-500/40',
    glow: 'rgba(20,184,166,0.45)',
    delay: 0.24,
  },
  {
    icon: FiMessageSquare,
    name: 'Bulk SMS',
    sub: 'SIM-based',
    headline: 'Reach at SIM rates',
    body: 'Run bulk SMS campaigns at SIM rates — no shortcode rentals, no A2P markup. Schedule sends, rotate active SIMs, track delivery in real time.',
    accent: 'from-amber-500 via-amber-600 to-orange-700',
    chip: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400',
    iconWrap: 'from-amber-500 to-amber-600 shadow-amber-500/40',
    glow: 'rgba(245,158,11,0.45)',
    delay: 0.32,
  },
];

export default function ChannelsShowcase() {
  return (
    <section id="channels" className="relative overflow-hidden py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.5 }}
            className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--primary-600)]"
          >
            Five channels · one softphone
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white sm:text-4xl lg:text-5xl"
          >
            Stop juggling tabs.{' '}
            <span className="bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent">
              Run every channel
            </span>{' '}
            from one console.
          </motion.h2>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {channels.map((c) => {
            const Icon = c.icon;
            return (
              <motion.div
                key={c.name}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: 0.55, ease: 'easeOut', delay: c.delay }}
              >
                <TiltCard className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white/70 p-6 shadow-sm backdrop-blur transition duration-300 hover:border-transparent hover:shadow-2xl dark:border-white/10 dark:bg-slate-900/60">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-0 blur-3xl transition duration-500 group-hover:opacity-100"
                    style={{
                      background: `radial-gradient(circle, ${c.glow}, ${c.glow.replace(/[\d.]+\)$/, '0)')} 70%)`,
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${c.iconWrap} text-white shadow-lg`}
                      style={{ transform: 'translateZ(40px)' }}
                    >
                      <Icon size={22} />
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${c.chip}`}
                    >
                      {c.sub}
                    </span>
                  </div>
                  <h3
                    className="mt-5 text-xl font-semibold text-slate-900 dark:text-white"
                    style={{ transform: 'translateZ(20px)' }}
                  >
                    {c.name}
                  </h3>
                  <p
                    className={`mt-1 bg-gradient-to-r ${c.accent} bg-clip-text text-sm font-semibold uppercase tracking-wide text-transparent`}
                  >
                    {c.headline}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {c.body}
                  </p>
                </TiltCard>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
