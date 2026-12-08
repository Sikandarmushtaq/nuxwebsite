'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores';
import { getDefaultRouteForRole } from '@/lib/utils/routing';

// Tiny client island. Renders nothing — just redirects authenticated users
// away from the landing page once the auth store has hydrated.
//
// Intentionally does NOT gate the page render on hydration: search engines
// and unauthenticated users see the marketing page on first paint. An
// authenticated user briefly sees it before router.replace kicks in, which
// is acceptable since they shouldn't be hitting `/` in the first place.
export default function AuthRedirect() {
  const router = useRouter();
  const { isAuthenticated, user, _hasHydrated } = useAuthStore();

  useEffect(() => {
    if (!_hasHydrated) return;
    if (isAuthenticated && user) {
      router.replace(getDefaultRouteForRole(user.role));
    }
  }, [_hasHydrated, isAuthenticated, user, router]);

  return null;
}
