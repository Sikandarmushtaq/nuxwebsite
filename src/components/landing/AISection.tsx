'use client';

import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { FiArrowRight, FiMic, FiUsers, FiZap } from 'react-icons/fi';
import { HiSparkles } from 'react-icons/hi2';

const transcript = [
  {
    who: 'agent',
    text: 'Hi Sarah, this is Nova from Nuxcall. Got a quick minute to talk about your call recording setup?',
  },
  { who: 'lead', text: 'Sure, I have about two minutes.' },
  { who: 'agent', text: 'Perfect. Are you currently recording WhatsApp calls or just calls?' },
  { who: 'lead', text: 'Just calls — WhatsApp is a gap for us.' },
  {
    who: 'agent',
    text: 'Got it. Let me hand you to a specialist who can show you the WhatsApp recording flow.',
  },
];

const capabilities = [
  { icon: FiZap, label: 'Dials in seconds, qualifies in real time' },
  { icon: FiUsers, label: 'Warm transfer to a human agent on intent' },
  { icon: FiMic, label: 'Voicemail detection + custom drop messages' },
  { icon: HiSparkles, label: 'Natural-sounding voice AI, multi-language, low latency' },
];

function AgentChat() {
  const [visible, setVisible] = useState(1);

  useEffect(() => {
    const id = setInterval(() => {
      setVisible((v) => (v >= transcript.length ? 1 : v + 1));
    }, 1800);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative w-full max-w-[520px] rounded-3xl border border-white/40 bg-white/70 p-5 shadow-2xl shadow-[#8b5cf6]/25 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/60">
      <div className="flex items-center justify-between border-b border-slate-200/60 pb-3 dark:border-white/10">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#6d28d9] text-white shadow-lg shadow-[#8b5cf6]/40">
            <HiSparkles size={16} />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Nova · AI agent</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Outbound · qualifying lead</p>
          </div>
        </div>
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600">
          Live
        </span>
      </div>

      <div className="mt-3 max-h-[260px] space-y-2 overflow-hidden">
        {transcript.slice(0, visible).map((line, idx) => (
          <motion.div
            key={`${idx}-${visible}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-snug ${
              line.who === 'agent'
                ? 'ml-0 mr-auto bg-[#8b5cf6]/10 text-slate-800 dark:bg-[#8b5cf6]/15 dark:text-slate-100'
                : 'ml-auto mr-0 bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-slate-100'
            }`}
          >
            {line.text}
          </motion.div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50/80 px-3 py-2 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
        <span className="font-mono">conf. score 0.92</span>
        <span className="flex items-center gap-1 font-semibold text-[#7c3aed] dark:text-[#a78bfa]">
          Transferring <FiArrowRight size={12} />
        </span>
      </div>
    </div>
  );
}

export default function AISection() {
  return (
    <section id="ai" className="relative overflow-hidden py-24 sm:py-28">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/40 to-transparent" />
      <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-2 lg:items-center lg:gap-16 lg:px-10">
        <motion.div
          initial={{ opacity: 0, x: -28 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6 }}
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8b5cf6]/30 bg-[#8b5cf6]/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-[#7c3aed] dark:text-[#a78bfa]">
            <HiSparkles size={14} />
            AI Auto-Dialer · live
          </span>
          <h2 className="mt-4 text-3xl font-semibold text-slate-900 dark:text-white sm:text-4xl">
            An AI agent that{' '}
            <span className="bg-gradient-to-r from-[#8b5cf6] via-[#7c3aed] to-[#6d28d9] bg-clip-text text-transparent">
              calls, qualifies, and transfers
            </span>{' '}
            warm
          </h2>
          <p className="mt-4 text-base text-slate-600 dark:text-slate-300 sm:text-lg">
            Spin up an AI agent that dials your list, holds a real conversation, qualifies the lead
            in real time, and warm-transfers to a human the moment intent shows up. Built on
            Natural-sounding voice AI. Multi-language, voicemail-aware, DNC-aware out of the box.
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {capabilities.map((c) => {
              const Icon = c.icon;
              return (
                <li
                  key={c.label}
                  className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white/60 p-3 backdrop-blur dark:border-white/10 dark:bg-white/5"
                >
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-[#8b5cf6]/15 text-[#7c3aed] dark:text-[#a78bfa]">
                    <Icon size={16} />
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-200">{c.label}</span>
                </li>
              );
            })}
          </ul>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 28 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.7 }}
          className="flex justify-center lg:justify-end"
        >
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
            className="w-full max-w-[520px]"
          >
            <AgentChat />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
