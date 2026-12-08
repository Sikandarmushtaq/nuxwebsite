'use client';

import { useEffect } from 'react';

// Fixes the "click /#channels from another page → land on blank section"
// bug. When Next.js navigates with a URL hash from another route, the
// browser scrolls to the anchor before framer-motion's `whileInView`
// IntersectionObservers attach — so the target section sits at
// opacity:0 / translateY waiting for a scroll event that never comes.
//
// Re-running window.scrollTo after a short delay (once observers are
// wired) triggers framer-motion's intersection callback for the
// target section, which fires the entrance animation correctly.
//
// Mount once on the landing page only.
export default function HashScroller() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const scrollToHash = () => {
      const hash = window.location.hash;
      if (!hash || hash.length < 2) return false;
      const el = document.getElementById(hash.slice(1));
      if (!el) return false;
      const top = el.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: 'smooth' });
      return true;
    };

    // Initial hash on mount (e.g. user landed at /#channels from another route).
    // Retry a few times because IntersectionObservers attach AFTER the first
    // paint, and section heights settle as fonts/images finish loading.
    let attempts = 0;
    const tick = () => {
      if (scrollToHash() || attempts >= 4) return;
      attempts++;
      setTimeout(tick, 200);
    };
    const t = setTimeout(tick, 100);

    // Subsequent hash changes (e.g. user clicks /#pricing while still on /)
    // — let onJump in NavBar handle the smooth scroll, but listen for
    // browser back/forward that change only the hash.
    const onHashChange = () => scrollToHash();
    window.addEventListener('hashchange', onHashChange);

    return () => {
      clearTimeout(t);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  return null;
}
