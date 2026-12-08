'use client';

import { motion, useInView } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

interface StatItem {
  value: string;
  label: string;
  numeric?: number;
  suffix?: string;
  decimals?: number;
}

const stats: StatItem[] = [
  { value: '5', label: 'Channels in one dialer', numeric: 5, suffix: '' },
  { value: '99.9%', label: 'Uptime SLA target', numeric: 99.9, suffix: '%', decimals: 1 },
  { value: '<200ms', label: 'Typical call setup', numeric: 200, suffix: 'ms' },
  { value: '24 / 7', label: 'Support coverage', numeric: 24, suffix: '/7' },
];

function useCountUp(target: number, start: boolean, duration = 1400) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    let frame: number;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      setValue(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, start, duration]);
  return value;
}

function StatCard({ stat, start }: { stat: StatItem; start: boolean }) {
  const count = useCountUp(stat.numeric ?? 0, start && stat.numeric !== undefined);
  const showCounted = stat.numeric !== undefined;
  const display = showCounted
    ? `${stat.suffix === 'ms' ? '<' : ''}${stat.decimals ? count.toFixed(stat.decimals) : Math.round(count)}${stat.suffix ?? ''}`
    : stat.value;

  return (
    <motion.div
      whileHover={{ y: -8, scale: 1.03 }}
      transition={{ duration: 0.25 }}
      className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70 p-6 text-center shadow-sm shadow-blue-500/5 backdrop-blur transition hover:border-transparent hover:shadow-xl hover:shadow-blue-500/20 dark:border-white/10 dark:bg-slate-900/60"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-[radial-gradient(circle,_rgba(59,130,246,0.3),_rgba(59,130,246,0)_70%)] opacity-0 blur-2xl transition duration-500 group-hover:opacity-100"
      />
      <div className="bg-gradient-to-br from-[var(--primary-600)] via-[var(--primary-500)] to-[var(--accent-500)] bg-clip-text text-3xl font-bold text-transparent sm:text-4xl">
        {display}
      </div>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{stat.label}</p>
    </motion.div>
  );
}

export default function Stats() {
  const ref = useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { margin: '-80px', once: true });

  return (
    <section id="about" className="relative py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-4"
        >
          {stats.map((stat) => (
            <StatCard key={stat.label} stat={stat} start={inView} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}
