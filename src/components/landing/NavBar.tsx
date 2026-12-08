'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ThemeLogo } from '@/components/ui';
import MobileMenu from './MobileMenu';
import ThemeToggle from './ThemeToggle';

const sections = [
  { id: 'channels', label: 'Channels',  href: '/#channels' },
  { id: 'whatsapp', label: 'WhatsApp',  href: '/#whatsapp' },
  { id: 'ai',       label: 'AI Dialer', href: '/#ai' },
  { id: 'compare',  label: 'Compare',   href: '/#compare' },
  { id: 'pricing',  label: 'Pricing',   href: '/#pricing' },
  { id: 'faq',      label: 'FAQ',       href: '/#faq' },
];

const pages = [
  { href: '/about',   label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export default function NavBar() {
  const [active, setActive] = useState<string | null>(null);
  const pathname = usePathname();
  const isLanding = pathname === '/';

  useEffect(() => {
    if (!isLanding) {
      setActive(null);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActive(visible[0].target.id);
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] }
    );
    const els = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [isLanding]);

  // Smooth-scroll within /landing; otherwise let Link navigate cross-page.
  const onJump = useCallback(
    (e: React.MouseEvent, id: string) => {
      if (!isLanding) return;
      const el = document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      const top = el.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: 'smooth' });
    },
    [isLanding]
  );

  const isPageActive = (href: string) => pathname === href;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/90 backdrop-blur-md supports-[backdrop-filter]:bg-white/75 dark:border-white/5 dark:bg-slate-950/60 dark:supports-[backdrop-filter]:bg-slate-950/40 relative">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <ThemeLogo alt="Nuxcall" className="w-9 h-9" />
            <span className="text-xl font-bold bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent">
              Nuxcall
            </span>
          </Link>
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-0.5">
            {sections.map((s) => {
              const isActive = active === s.id;
              return (
                <Link
                  key={s.id}
                  href={s.href}
                  onClick={(e) => onJump(e, s.id)}
                  className={`relative rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-[var(--primary-600)]'
                      : 'text-[var(--foreground)] hover:text-[var(--primary-600)]'
                  }`}
                >
                  <span className="relative z-10">{s.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 -z-0 rounded-full bg-gradient-to-r from-[var(--primary-600)]/12 via-[#25D366]/10 to-[#8b5cf6]/12"
                    />
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="nav-underline"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute -bottom-px left-3 right-3 h-0.5 rounded-full bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6]"
                    />
                  )}
                </Link>
              );
            })}
            <span className="mx-2 h-4 w-px bg-slate-300/60 dark:bg-white/10" aria-hidden="true" />
            {pages.map((p) => (
              <Link
                key={p.href}
                href={p.href}
                className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  isPageActive(p.href)
                    ? 'text-[var(--primary-600)]'
                    : 'text-[var(--foreground)] hover:text-[var(--primary-600)]'
                }`}
              >
                {p.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className="hidden sm:inline-flex px-3 py-2 text-sm font-medium text-[var(--foreground)] hover:text-[var(--primary-600)] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/signup/start"
              className="rounded-full bg-[var(--primary-600)] px-5 py-2.5 text-center text-sm font-semibold text-white shadow-lg shadow-blue-500/30 transition hover:scale-[1.03] hover:bg-[var(--primary-700)]"
            >
              Get Started
            </Link>
            <MobileMenu />
          </div>
        </div>
      </div>
    </header>
  );
}
