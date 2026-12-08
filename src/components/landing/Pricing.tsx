'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useState } from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { FiCheck, FiMessageSquare, FiMic, FiPhoneCall } from 'react-icons/fi';
import { HiSparkles } from 'react-icons/hi2';

interface PricingTier {
  name: string;
  slug: string;
  monthly: number | null; // null = custom
  description: string;
  channels: { sip: boolean; whatsapp: boolean; ai: boolean; recording: boolean; sms: boolean };
  features: string[];
  highlighted: boolean;
}

const YEARLY_DISCOUNT = 0.2;

const tiers: PricingTier[] = [
  {
    name: 'Starter',
    slug: 'starter',
    monthly: 60,
    description: 'Calls-first dialer for small teams.',
    channels: { sip: true, whatsapp: false, ai: false, recording: true, sms: false },
    features: ['Up to 3 users', 'Unlimited calling', 'Manual call recording', 'Email support'],
    highlighted: false,
  },
  {
    name: 'Professional',
    slug: 'professional',
    monthly: 120,
    description: 'Calls + WhatsApp + SMS, one inbox.',
    channels: { sip: true, whatsapp: true, ai: false, recording: true, sms: true },
    features: [
      'Up to 3 users',
      'Unlimited calling',
      'Auto call recording',
      'WhatsApp calls + messaging',
      'WhatsApp call recording',
      '5,000 SMS — communication + marketing',
      'Auto-send SMS campaigns',
      'Advanced analytics',
      'Priority support',
    ],
    highlighted: true,
  },
  {
    name: 'Custom',
    slug: 'custom',
    monthly: null,
    description: 'Tailored plans for larger teams and bespoke needs.',
    channels: { sip: true, whatsapp: true, ai: false, recording: true, sms: true },
    features: [
      'Everything in Professional',
      'Custom user & usage limits',
      'Custom integrations + SLA',
      'Dedicated support',
    ],
    highlighted: false,
  },
];

const channelChip = (
  active: boolean,
  Icon: React.ComponentType<{ size?: number }>,
  label: string,
  activeClass: string
) => (
  <span
    key={label}
    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition ${
      active
        ? activeClass
        : 'border-slate-200/80 bg-white/40 text-slate-400 line-through dark:border-white/10 dark:bg-white/5 dark:text-slate-600'
    }`}
  >
    <Icon size={10} />
    {label}
  </span>
);

function priceFor(tier: PricingTier, billing: 'monthly' | 'yearly'): string {
  if (tier.monthly === null) return 'Custom';
  if (billing === 'monthly') return `$${tier.monthly}`;
  return `$${Math.round(tier.monthly * (1 - YEARLY_DISCOUNT))}`;
}

export default function Pricing() {
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('monthly');

  return (
    <section id="pricing" className="relative py-24 sm:py-28">
      <div className="mx-auto max-w-7xl px-6 lg:px-10">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--primary-600)]">
            Pricing
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white sm:text-4xl">
            Pick the channels you need.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 dark:text-slate-300">
            Start with calls. Add WhatsApp when you&apos;re ready. Scale to a custom plan the day
            you need it. No surprise add-ons.
          </p>

          {/* Billing toggle */}
          <div className="mt-8 inline-flex items-center gap-3">
            <div className="relative inline-flex items-center rounded-full border border-slate-200/80 bg-white/60 p-1 backdrop-blur dark:border-white/10 dark:bg-white/5">
              <motion.span
                layout
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                className="absolute inset-y-1 rounded-full bg-gradient-to-r from-[var(--primary-600)] to-[var(--primary-700)] shadow-md shadow-blue-500/30"
                style={{
                  width: 'calc(50% - 4px)',
                  left: billing === 'monthly' ? 4 : 'calc(50% + 0px)',
                }}
              />
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`relative z-10 rounded-full px-5 py-1.5 text-sm font-semibold transition ${
                  billing === 'monthly' ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('yearly')}
                className={`relative z-10 rounded-full px-5 py-1.5 text-sm font-semibold transition ${
                  billing === 'yearly' ? 'text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Yearly
              </button>
            </div>
            <AnimatePresence>
              {billing === 'yearly' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8, x: -8 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  exit={{ opacity: 0, scale: 0.8, x: -8 }}
                  className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-600"
                >
                  Save 20%
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {tiers.map((tier) => (
            <motion.div
              key={tier.name}
              whileHover={{ y: -10, scale: 1.02 }}
              transition={{ duration: 0.3 }}
              className={`relative flex h-full flex-col overflow-hidden rounded-3xl border p-8 backdrop-blur transition ${
                tier.highlighted
                  ? 'border-transparent bg-gradient-to-br from-white/90 via-white/80 to-white/90 shadow-2xl shadow-blue-500/30 ring-2 ring-[var(--primary-600)]/40 dark:from-slate-900/80 dark:via-slate-900/70 dark:to-slate-900/80'
                  : 'border-slate-200/80 bg-white/70 shadow-sm shadow-blue-500/5 hover:shadow-xl hover:shadow-blue-500/15 dark:border-white/10 dark:bg-slate-900/60'
              }`}
            >
              {tier.highlighted && (
                <span className="absolute right-6 top-6 rounded-full bg-gradient-to-r from-[var(--primary-600)] to-[#25D366] px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white shadow-sm shadow-blue-500/40">
                  Most popular
                </span>
              )}
              <h3 className="text-xl font-semibold text-slate-900 dark:text-white">{tier.name}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{tier.description}</p>

              <div className="mt-5 flex flex-wrap gap-1.5">
                {channelChip(
                  tier.channels.sip,
                  FiPhoneCall,
                  'Calls',
                  'border-[var(--primary-600)]/40 bg-[var(--primary-600)]/10 text-[var(--primary-600)]'
                )}
                {channelChip(
                  tier.channels.whatsapp,
                  FaWhatsapp,
                  'WA',
                  'border-[#25D366]/40 bg-[#25D366]/10 text-[#128c7e] dark:text-[#25D366]'
                )}
                {channelChip(
                  tier.channels.sms,
                  FiMessageSquare,
                  'SMS',
                  'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                )}
                {channelChip(
                  tier.channels.ai,
                  HiSparkles,
                  'AI',
                  'border-[#8b5cf6]/40 bg-[#8b5cf6]/10 text-[#7c3aed] dark:text-[#a78bfa]'
                )}
                {channelChip(
                  tier.channels.recording,
                  FiMic,
                  'REC',
                  'border-[var(--accent-500)]/40 bg-[var(--accent-500)]/10 text-[var(--accent-600)]'
                )}
              </div>

              <div className="mt-6 flex items-baseline gap-2">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={`${tier.slug}-${billing}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className="text-4xl font-bold text-slate-900 dark:text-white"
                  >
                    {priceFor(tier, billing)}
                  </motion.span>
                </AnimatePresence>
                {tier.monthly !== null && (
                  <span className="text-sm text-slate-500 dark:text-slate-400">
                    /mo{billing === 'yearly' ? ' billed annually' : ''}
                  </span>
                )}
              </div>

              <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <FiCheck className="mt-0.5 flex-shrink-0 text-[var(--accent-500)]" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Link
                  href={`/signup/start?plan=${tier.slug}&billing=${billing}`}
                  className={`inline-flex w-full items-center justify-center rounded-full px-5 py-3 text-sm font-semibold transition ${
                    tier.highlighted
                      ? 'bg-[var(--primary-600)] text-white shadow-lg shadow-blue-500/40 hover:bg-[var(--primary-700)] hover:scale-[1.02]'
                      : 'border border-slate-200/80 bg-white/60 text-slate-700 shadow-sm hover:border-transparent hover:bg-slate-100 dark:border-white/20 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10'
                  }`}
                >
                  {tier.monthly === null ? 'Contact Sales' : 'Get Started'}
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
