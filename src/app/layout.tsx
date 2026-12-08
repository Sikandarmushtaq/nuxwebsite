import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { DebugLoggerInit } from '@/components/DebugLoggerInit';
import { Providers } from '@/components/Providers';
import NoFlashTheme from '@/components/landing/NoFlashTheme';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap', // Performance: prevent FOIT (Flash of Invisible Text)
});

export const metadata: Metadata = {
  title: 'Nuxcall',
  description: 'Next-Generation Cloud Communication Platform',
  icons: {
    apple: '/logo.png',
  },
};

// Mobile viewport. `viewportFit: 'cover'` is REQUIRED for the
// `env(safe-area-inset-*)` helpers (Android gesture nav / notches) to resolve
// to non-zero values. We deliberately do NOT set maximumScale/userScalable —
// pinch-to-zoom stays enabled for accessibility.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        {/* Restore the saved theme before paint — site-wide, so refresh keeps it. */}
        <NoFlashTheme />
        <DebugLoggerInit />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
