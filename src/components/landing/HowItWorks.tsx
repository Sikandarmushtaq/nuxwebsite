'use client';

import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { useRef } from 'react';
import {
  FiArchive,
  FiList,
  FiPhoneOutgoing,
  FiUsers,
} from 'react-icons/fi';
import { HiSparkles } from 'react-icons/hi2';

const steps = [
  {
    n: 1,
    icon: FiList,
    title: 'Drop in your list',
    body: 'Upload a CSV or sync from your CRM. Phone numbers, names, dynamic context per row.',
    accent: 'from-[var(--primary-600)] to-[var(--primary-700)]',
    activeAt: 0.05,
  },
  {
    n: 2,
    icon: FiPhoneOutgoing,
    title: 'AI agent dials',
    body: 'Agents ring the list at your concurrency limit, in your calling hours, against your DNC.',
    accent: 'from-[#25D366] to-[#128c7e]',
    activeAt: 0.25,
  },
  {
    n: 3,
    icon: HiSparkles,
    title: 'Qualifies in real time',
    body: 'Holds a real conversation, scores intent, collects answers, detects voicemail.',
    accent: 'from-[#8b5cf6] to-[#6d28d9]',
    activeAt: 0.5,
  },
  {
    n: 4,
    icon: FiUsers,
    title: 'Warm transfer',
    body: 'On intent, the call routes live to a human agent on their Nuxcall softphone.',
    accent: 'from-[#f59e0b] to-[#d97706]',
    activeAt: 0.75,
  },
  {
    n: 5,
    icon: FiArchive,
    title: 'Recorded + searchable',
    body: 'Transcript, audio, analysis stored per-org. Searchable inside the dashboard.',
    accent: 'from-[var(--accent-500)] to-[var(--accent-600)]',
    activeAt: 0.95,
  },
];

function ScrollStep({
  step,
  index,
  scrollYProgress,
}: {
  step: (typeof steps)[number];
  index: number;
  scrollYProgress: ReturnType<typeof useScroll>['scrollYProgress'];
}) {
  const Icon = step.icon;
  // Each step's icon scales/lights up as the scroll progress reaches its threshold.
  const range = [step.activeAt - 0.12, step.activeAt];
  const iconScale = useTransform(scrollYProgress, range, [0.92, 1.08]);
  const iconBrightness = useTransform(scrollYProgress, range, [0.55, 1]);
  const iconFilter = useTransform(iconBrightness, (v) => `brightness(${v})`);
  const glowOpacity = useTransform(scrollYProgress, range, [0, 0.7]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.55, delay: 0.1 + index * 0.1, ease: 'easeOut' }}
      className="relative flex flex-col items-center text-center"
    >
      <div className="relative">
        {/* Behind-glow that brightens as scroll reaches this step */}
        <motion.span
          style={{ opacity: glowOpacity }}
          className={`absolute inset-0 -m-2 rounded-3xl bg-gradient-to-br ${step.accent} blur-xl`}
          aria-hidden="true"
        />
        <motion.span
          style={{ scale: iconScale, filter: iconFilter }}
          className={`relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${step.accent} text-white shadow-xl ring-4 ring-white dark:ring-slate-950`}
        >
          <Icon size={22} />
        </motion.span>
        <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-[10px] font-bold text-white shadow-md dark:border-slate-950 dark:bg-white dark:text-slate-900">
          {step.n}
        </span>
      </div>
      <h3 className="mt-5 text-base font-bold text-slate-900 dark:text-white">{step.title}</h3>
      <p className="mt-2 max-w-[200px] text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {step.body}
      </p>
    </motion.div>
  );
}

export default function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress: rawProgress } = useScroll({
    target: ref,
    offset: ['start 75%', 'end 25%'],
  });
  // Smooth out the connector line and progressive states.
  const scrollYProgress = useSpring(rawProgress, {
    stiffness: 110,
    damping: 28,
    mass: 0.4,
  });
  const linePathLength = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section id="how-it-works" className="relative py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.5 }}
            className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--primary-600)]"
          >
            How it works
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white sm:text-4xl lg:text-5xl"
          >
            From cold list to{' '}
            <span className="bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent">
              warm hand-off
            </span>{' '}
            in five steps.
          </motion.h2>
        </div>

        <div ref={ref} className="relative mt-16">
          {/* Connector line — fills progressively as the user scrolls past */}
          <div className="pointer-events-none absolute left-0 right-0 top-7 hidden lg:block">
            <svg
              width="100%"
              height="2"
              viewBox="0 0 1000 2"
              preserveAspectRatio="none"
              className="overflow-visible"
            >
              {/* Track */}
              <line
                x1="60"
                y1="1"
                x2="940"
                y2="1"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="4 6"
                className="text-slate-200 dark:text-white/10"
              />
              {/* Fill */}
              <motion.line
                x1="60"
                y1="1"
                x2="940"
                y2="1"
                stroke="url(#connectorGradient)"
                strokeWidth="3"
                strokeLinecap="round"
                style={{ pathLength: linePathLength }}
              />
              <defs>
                <linearGradient id="connectorGradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="rgb(59,130,246)" />
                  <stop offset="35%" stopColor="rgb(37,211,102)" />
                  <stop offset="70%" stopColor="rgb(139,92,246)" />
                  <stop offset="100%" stopColor="rgb(20,184,166)" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          <div className="grid gap-8 lg:grid-cols-5">
            {steps.map((step, i) => (
              <ScrollStep
                key={step.n}
                step={step}
                index={i}
                scrollYProgress={scrollYProgress}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
