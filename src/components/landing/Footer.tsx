import Link from 'next/link';
import { FaFacebookF, FaInstagram, FaLinkedinIn } from 'react-icons/fa';
import { ThemeLogo } from '../ui';

const columns = [
  {
    title: 'Product',
    links: [
      { label: 'Channels', href: '/#channels' },
      { label: 'WhatsApp', href: '/#whatsapp' },
      { label: 'AI Dialer', href: '/#ai' },
      { label: 'Bulk SMS', href: '/#channels' },
      { label: 'Pricing', href: '/#pricing' },
      { label: 'Compare', href: '/#compare' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'FAQ', href: '/#faq' },
      { label: 'Security', href: '/security' },
      { label: 'Nuxcall vs Aircall', href: '/vs/aircall' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy', href: '/privacy' },
      { label: 'Terms', href: '/terms' },
    ],
  },
];

const socials = [
  { href: 'https://instagram.com/bitnextechnologies', Icon: FaInstagram, label: 'Instagram' },
  {
    href: 'https://www.linkedin.com/company/bitnex-technologies/',
    Icon: FaLinkedinIn,
    label: 'LinkedIn',
  },
  { href: 'https://facebook.com/bitnextechnologies', Icon: FaFacebookF, label: 'Facebook' },
];

export default function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-slate-200/80 bg-white/50 backdrop-blur dark:border-white/10 dark:bg-slate-950/50">
      <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
          {/* Brand */}
          <div className="lg:pr-8">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <ThemeLogo alt="Nuxcall" className="w-10 h-10" />
              <span className="text-xl font-bold bg-gradient-to-r from-[var(--primary-600)] via-[#25D366] to-[#8b5cf6] bg-clip-text text-transparent">
                Nuxcall
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              The professional dialer for revenue teams. Calls, WhatsApp Business, AI auto-dialer
              and compliance recording — all in one softphone.
            </p>
            <div className="mt-5 flex items-center gap-2">
              {socials.map((s) => {
                const Icon = s.Icon;
                return (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/60 text-slate-600 shadow-sm transition hover:border-transparent hover:bg-[var(--primary-600)] hover:text-white dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                  >
                    <Icon size={14} />
                  </a>
                );
              })}
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                {col.title}
              </h4>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-slate-700 transition hover:text-[var(--primary-600)] dark:text-slate-300"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-slate-200/80 pt-6 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400 sm:flex-row">
          <p>© {new Date().getFullYear()} Bitnex Technologies. All rights reserved.</p>
          <p>Built for revenue teams. Made with care.</p>
        </div>
      </div>
    </footer>
  );
}
