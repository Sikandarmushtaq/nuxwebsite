import AnimatedMesh from '@/components/landing/AnimatedMesh';
import BackToTop from '@/components/landing/BackToTop';
import { ConfettiProvider } from '@/components/landing/ConfettiBurst';
import ConsentBanner from '@/components/landing/ConsentBanner';
import CursorPulse from '@/components/landing/CursorPulse';
import FloatingDemoPill from '@/components/landing/FloatingDemoPill';
import Footer from '@/components/landing/Footer';
import MarketingErrorBoundary from '@/components/landing/MarketingErrorBoundary';
import NavBar from '@/components/landing/NavBar';
import PageTransition from '@/components/landing/PageTransition';
import ScrollProgress from '@/components/landing/ScrollProgress';
import SectionDots from '@/components/landing/SectionDots';
import { ThemeProvider } from '@/components/landing/ThemeProvider';
import { OrganizationSchema, WebSiteSchema } from '@/lib/seo/schemas';

// Shared chrome for all marketing routes — landing, about, contact,
// privacy, terms, security. Mounts once for the route group, so the
// cursor pulse, mesh background, and scroll progress persist across
// in-group navigation without remounting.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <OrganizationSchema />
      <WebSiteSchema />
      {/* Anti-flash theme restore is mounted once site-wide in the root layout. */}
      <ThemeProvider>
        <ConfettiProvider>
          {/*
            Note: framer-motion's global <MotionConfig reducedMotion="user">
            was deliberately removed. It killed essential product animations
            (waveform, MiniBars, scroll-driven counters) for users with the
            OS reduce-motion flag on. Truly decorative noise (CursorPulse,
            Marquee, Confetti) is still gated via useReducedMotionPref so
            motion-sensitive users get a calmer page without losing the
            functional animations that show what the product does.
          */}
          <ScrollProgress />
          <AnimatedMesh />
          <CursorPulse />

          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-[var(--card)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[var(--foreground)] focus:shadow-lg"
          >
            Skip to content
          </a>

          <NavBar />
          <MarketingErrorBoundary>
            <PageTransition>{children}</PageTransition>
          </MarketingErrorBoundary>
          <Footer />

          <SectionDots />
          <FloatingDemoPill />
          <BackToTop />
          <ConsentBanner />
        </ConfettiProvider>
      </ThemeProvider>
    </>
  );
}
