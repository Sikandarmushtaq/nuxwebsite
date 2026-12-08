'use client';

import Link from 'next/link';
import { useState } from 'react';
import { FiMenu, FiX } from 'react-icons/fi';

const links = [
  { href: '/#channels', label: 'Channels' },
  { href: '/#whatsapp', label: 'WhatsApp' },
  { href: '/#ai',       label: 'AI Dialer' },
  { href: '/#compare',  label: 'Compare' },
  { href: '/#pricing',  label: 'Pricing' },
  { href: '/#faq',      label: 'FAQ' },
  { href: '/about',            label: 'About' },
  { href: '/contact',          label: 'Contact' },
  { href: '/login',            label: 'Sign in' },
];

export default function MobileMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        aria-label="Toggle menu"
        aria-expanded={open}
        aria-controls="mobile-menu-drawer"
        className="lg:hidden p-2 text-[var(--foreground)]"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <FiX className="w-6 h-6" /> : <FiMenu className="w-6 h-6" />}
      </button>
      {open && (
        <div
          id="mobile-menu-drawer"
          className="lg:hidden absolute left-0 right-0 top-full border-t border-[var(--border)] bg-[var(--card)]"
        >
          <div className="max-h-[80vh] overflow-y-auto px-4 py-4 space-y-3">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="block text-sm font-medium text-[var(--foreground)] hover:text-[var(--primary-600)]"
                onClick={close}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
