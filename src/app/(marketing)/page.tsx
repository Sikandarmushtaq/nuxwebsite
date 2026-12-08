import type { Metadata } from 'next';
import AISection from '@/components/landing/AISection';
import AuthRedirect from '@/components/landing/AuthRedirect';
import BentoGrid from '@/components/landing/BentoGrid';
import BuiltOn from '@/components/landing/BuiltOn';
import ChannelsShowcase from '@/components/landing/ChannelsShowcase';
import ChannelSwitcher from '@/components/landing/ChannelSwitcher';
import Comparison from '@/components/landing/Comparison';
import CTA from '@/components/landing/CTA';
import FAQ from '@/components/landing/FAQ';
import HashScroller from '@/components/landing/HashScroller';
import Hero from '@/components/landing/Hero';
import HowItWorks from '@/components/landing/HowItWorks';
import Manifesto from '@/components/landing/Manifesto';
import Marquee from '@/components/landing/Marquee';
import Pricing from '@/components/landing/Pricing';
import SectionDivider from '@/components/landing/SectionDivider';
import Stats from '@/components/landing/Stats';
import WhatsAppSection from '@/components/landing/WhatsAppSection';
import { faqItems } from '@/lib/landing/faq-data';
import { FAQPageSchema, SoftwareApplicationSchema } from '@/lib/seo/schemas';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nuxcall.com';
const title = 'Nuxcall: AI Dialer, WhatsApp Calling & Bulk SMS Softphone';
const description =
  'Nuxcall is the all-in-one cloud softphone for sales: voice calls, WhatsApp Business calling, AI auto-dialer, bulk SMS campaigns and call recording.';
const keywords = [
  'cloud dialer',
  'voip dialer',
  'softphone',
  'ai auto dialer',
  'whatsapp business calling',
  'whatsapp business api',
  'bulk sms software',
  'bulk sms gateway',
  'call recording software',
  'sales dialer',
  'cloud contact center',
  'multi channel dialer',
];

export const metadata: Metadata = {
  title,
  description,
  keywords,
  metadataBase: new URL(siteUrl),
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: siteUrl,
    siteName: 'Nuxcall',
    title,
    description,
    images: [
      { url: '/og-image.png', width: 1200, height: 630, alt: 'Nuxcall multi-channel dialer' },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/og-image.png'],
  },
  robots: { index: true, follow: true },
};

export default function LandingPage() {
  return (
    <>
      <SoftwareApplicationSchema />
      <FAQPageSchema items={faqItems} />
      <AuthRedirect />
      <HashScroller />
      <main id="main-content">
        <Hero />
        <Stats />
        <Marquee />
        <Manifesto />
        <ChannelsShowcase />
        <ChannelSwitcher />
        <SectionDivider />
        <BentoGrid />
        <WhatsAppSection />
        <AISection />
        <SectionDivider />
        <HowItWorks />
        <Comparison />
        <BuiltOn />
        <SectionDivider />
        <Pricing />
        <FAQ />
        <CTA />
      </main>
    </>
  );
}
