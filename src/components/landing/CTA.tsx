'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { FaWhatsapp } from 'react-icons/fa';
import { FiArrowRight, FiMessageSquare, FiPhoneCall } from 'react-icons/fi';
import { HiSparkles } from 'react-icons/hi2';
import { useConfetti } from './ConfettiBurst';
import MagneticButton from './MagneticButton';

export default function CTA() {
  const { fire } = useConfetti();
  return (
    <section id="contact" className="relative overflow-hidden py-24">
      <div className="absolute inset-0 bg-gradient-to-br from-[var(--primary-700)] via-[#1e3a8a] to-[#312e81]" />
      <motion.div
        animate={{ x: [0, 60, -40, 0], y: [0, -30, 20, 0] }}
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 rounded-full bg-[radial-gradient(circle,_rgba(37,211,102,0.45),_rgba(37,211,102,0)_70%)] blur-3xl"
        aria-hidden="true"
      />
      <motion.div
        animate={{ x: [0, -50, 30, 0], y: [0, 40, -20, 0] }}
        transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -bottom-20 -left-20 h-96 w-96 rounded-full bg-[radial-gradient(circle,_rgba(139,92,246,0.4),_rgba(139,92,246,0)_70%)] blur-3xl"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-6xl px-6 text-white lg:px-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6 }}
          className="relative overflow-hidden rounded-3xl border border-white/20 bg-white/10 px-6 py-14 text-center shadow-2xl shadow-blue-500/30 backdrop-blur-xl sm:px-12 sm:py-16"
        >
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-white/5"
            aria-hidden="true"
          />
          <div className="relative flex flex-col items-center gap-7">
            <div className="flex items-center gap-3 text-white/80">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur">
                <FiPhoneCall size={18} />
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#25D366]/30 backdrop-blur">
                <FaWhatsapp size={18} />
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/30 backdrop-blur">
                <FiMessageSquare size={18} />
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#8b5cf6]/30 backdrop-blur">
                <HiSparkles size={18} />
              </span>
            </div>
            <h2 className="text-3xl font-semibold sm:text-5xl">
              Every channel.{' '}
              <span className="bg-gradient-to-r from-white via-[#25D366] to-[#a78bfa] bg-clip-text text-transparent">
                One dialer.
              </span>
            </h2>
            <p className="max-w-2xl text-base text-white/85 sm:text-lg">
              Spin up calls, WhatsApp Business, and the AI auto-dialer in days &mdash; not months.
              Built for revenue teams that can&apos;t afford to miss a conversation.
            </p>
            <div className="flex w-full flex-col gap-4 sm:w-auto sm:flex-row">
              <MagneticButton strength={16}>
                <Link
                  href="/signup/start"
                  onClick={(e) => fire(e.clientX, e.clientY, 28)}
                  className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[var(--primary-700)] shadow-xl transition hover:scale-[1.04]"
                >
                  Start Free Trial
                  <FiArrowRight className="transition-transform group-hover:translate-x-1" />
                </Link>
              </MagneticButton>
              <MagneticButton strength={12}>
                <a
                  href="mailto:sales@nuxcall.com?subject=Demo%20Request"
                  className="inline-flex items-center justify-center rounded-full border border-white/30 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  Schedule Demo
                </a>
              </MagneticButton>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
