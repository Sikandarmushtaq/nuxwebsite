'use client';

import { motion } from 'framer-motion';
import { FaWhatsapp } from 'react-icons/fa';
import { FiMessageSquare, FiMic, FiPhoneCall } from 'react-icons/fi';

const pillars = [
  {
    icon: FiPhoneCall,
    title: 'WhatsApp Business Calling',
    description:
      'Inbound and outbound voice calls over WhatsApp Business — handled in the same softphone as your call traffic. No tab switching, no separate apps.',
    points: ['Inbound + outbound', 'Multi-device ready', 'Same call queue'],
  },
  {
    icon: FiMessageSquare,
    title: 'WhatsApp Messaging',
    description:
      'Two-way conversations, approved templates, media, and a unified inbox shared across your team. Sales and support reply from the same console as their calls.',
    points: ['Templates + media', 'Unified team inbox', '24-hour conversation windows'],
  },
  {
    icon: FiMic,
    title: 'WhatsApp Call Recording',
    description:
      'Compliance-grade recording for every WhatsApp call. Stored securely, searchable, with transcripts ready for QA, training, and dispute resolution.',
    points: ['Encrypted storage', 'Searchable transcripts', 'Per-org retention rules'],
  },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.14 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 28 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.55, ease: 'easeOut' as const } },
};

export default function WhatsAppSection() {
  return (
    <section id="whatsapp" className="relative overflow-hidden py-24 sm:py-28">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#25D366]/40 to-transparent" />
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.55 }}
            className="inline-flex items-center gap-2 rounded-full border border-[#25D366]/30 bg-[#25D366]/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.24em] text-[#128c7e] dark:text-[#25D366]"
          >
            <FaWhatsapp size={14} />
            WhatsApp Business
          </motion.div>
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.05 }}
            className="mt-4 text-3xl font-semibold text-slate-900 dark:text-white sm:text-4xl"
          >
            Reach customers on the channel{' '}
            <span className="bg-gradient-to-r from-[#25D366] via-[#128c7e] to-[#075e54] bg-clip-text text-transparent">
              they actually answer
            </span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="mx-auto mt-4 max-w-2xl text-base text-slate-600 dark:text-slate-300"
          >
            Voice, messaging, and recording over WhatsApp Business — natively wired into the same
            dialer your team already uses for calls. No bolt-on apps, no fragmented context.
          </motion.p>
        </div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: '-80px' }}
          className="mt-14 grid gap-6 lg:grid-cols-3"
        >
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <motion.div
                key={pillar.title}
                variants={itemVariants}
                whileHover={{ y: -10, scale: 1.015 }}
                className="group relative overflow-hidden rounded-3xl border border-[#25D366]/20 bg-white/70 p-7 shadow-sm shadow-[#25D366]/10 backdrop-blur transition duration-300 hover:border-[#25D366]/40 hover:shadow-2xl hover:shadow-[#25D366]/25 dark:border-white/10 dark:bg-slate-900/60"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[radial-gradient(circle,_rgba(37,211,102,0.35),_rgba(37,211,102,0)_70%)] opacity-0 blur-2xl transition duration-500 group-hover:opacity-100"
                />
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#25D366] to-[#128c7e] text-white shadow-lg shadow-[#25D366]/30">
                    <Icon size={22} />
                  </span>
                  <FaWhatsapp className="text-[#25D366]/40" size={20} />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-slate-900 dark:text-white">
                  {pillar.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {pillar.description}
                </p>
                <ul className="mt-5 space-y-2">
                  {pillar.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#25D366]" />
                      {point}
                    </li>
                  ))}
                </ul>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
