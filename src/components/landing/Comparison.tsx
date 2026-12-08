'use client';

import { motion } from 'framer-motion';
import { FiCheck, FiMinus, FiX } from 'react-icons/fi';

type Cell = 'yes' | 'no' | 'partial';

interface Row {
  feature: string;
  nuxcall: Cell;
  twilio: Cell;
  ringcentral: Cell;
  googlevoice: Cell;
}

const rows: Row[] = [
  { feature: 'Voice calls', nuxcall: 'yes', twilio: 'yes', ringcentral: 'yes', googlevoice: 'yes' },
  {
    feature: 'WhatsApp Business calling',
    nuxcall: 'yes',
    twilio: 'no',
    ringcentral: 'no',
    googlevoice: 'no',
  },
  {
    feature: 'WhatsApp messaging in dialer',
    nuxcall: 'yes',
    twilio: 'partial',
    ringcentral: 'no',
    googlevoice: 'no',
  },
  {
    feature: 'WhatsApp call recording',
    nuxcall: 'yes',
    twilio: 'no',
    ringcentral: 'no',
    googlevoice: 'no',
  },
  {
    feature: 'Bulk SIM SMS campaigns',
    nuxcall: 'yes',
    twilio: 'partial',
    ringcentral: 'partial',
    googlevoice: 'no',
  },
  {
    feature: 'Built-in AI auto-dialer',
    nuxcall: 'yes',
    twilio: 'no',
    ringcentral: 'no',
    googlevoice: 'no',
  },
  {
    feature: 'Warm transfer (AI → human)',
    nuxcall: 'yes',
    twilio: 'no',
    ringcentral: 'no',
    googlevoice: 'no',
  },
  {
    feature: 'Single softphone for all',
    nuxcall: 'yes',
    twilio: 'no',
    ringcentral: 'partial',
    googlevoice: 'no',
  },
  {
    feature: 'Multi-tenant org isolation',
    nuxcall: 'yes',
    twilio: 'partial',
    ringcentral: 'yes',
    googlevoice: 'partial',
  },
];

const cellRender: Record<Cell, React.ReactNode> = {
  yes: (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 ring-2 ring-emerald-500/30">
      <FiCheck size={14} strokeWidth={3} />
    </span>
  ),
  no: (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/10 text-rose-500 ring-1 ring-rose-500/20">
      <FiX size={14} />
    </span>
  ),
  partial: (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/10 text-amber-500 ring-1 ring-amber-500/20">
      <FiMinus size={14} />
    </span>
  ),
};

const competitors = [
  {
    key: 'nuxcall' as const,
    label: 'Nuxcall',
    accent: 'from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6]',
  },
  { key: 'twilio' as const, label: 'Twilio Flex', accent: 'from-slate-400 to-slate-500' },
  { key: 'ringcentral' as const, label: 'RingCentral', accent: 'from-slate-400 to-slate-500' },
  { key: 'googlevoice' as const, label: 'Google Voice', accent: 'from-slate-400 to-slate-500' },
];

export default function Comparison() {
  return (
    <section id="compare" className="relative overflow-hidden py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.5 }}
            className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--primary-600)]"
          >
            Honest comparison
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white sm:text-4xl lg:text-5xl"
          >
            Why teams switch{' '}
            <span className="bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent">
              from the rest
            </span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="mx-auto mt-4 max-w-2xl text-base text-slate-600 dark:text-slate-300"
          >
            Public capabilities as of 2026. Partial means the vendor offers a workaround, not a
            native feature. We update this when they ship.
          </motion.p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6, delay: 0.15 }}
          className="mt-12 overflow-hidden rounded-3xl border border-slate-200/80 bg-white/70 shadow-2xl shadow-blue-500/10 backdrop-blur dark:border-white/10 dark:bg-slate-900/60"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/10">
                  <th className="px-5 py-5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Capability
                  </th>
                  {competitors.map((c) => (
                    <th key={c.key} className="px-3 py-5 text-center">
                      <span
                        className={`inline-block bg-gradient-to-r ${c.accent} bg-clip-text text-base font-bold tracking-tight text-transparent`}
                      >
                        {c.label}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={row.feature}
                    className={`border-b border-slate-200/60 transition hover:bg-[var(--primary-600)]/[0.03] dark:border-white/5 ${
                      i % 2 === 1 ? 'bg-slate-50/50 dark:bg-white/[0.02]' : ''
                    }`}
                  >
                    <td className="px-5 py-4 text-left font-medium text-slate-800 dark:text-slate-200">
                      {row.feature}
                    </td>
                    {competitors.map((c) => (
                      <td
                        key={c.key}
                        className={`px-3 py-4 text-center ${
                          c.key === 'nuxcall'
                            ? 'bg-gradient-to-b from-[var(--primary-600)]/[0.04] to-[#25D366]/[0.04]'
                            : ''
                        }`}
                      >
                        {cellRender[row[c.key]]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
