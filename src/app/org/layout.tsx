'use client';

/**
 * /org/* root layout — shared shell for owner + manager.
 *
 * This layout deliberately does NOT enforce role === 'owner'. The owner-only
 * gate lives in app/org/(owner-only)/layout.tsx, scoped to the routes inside
 * that route group.
 *
 * Why: per-org WhatsApp setup at /org/whatsapp/* must be reachable by both
 * owners (full org admin) and managers with wa_enabled (delegated WA admin).
 * The backend already gates /api/v1/whatsapp/org/* with requireOwnerOrManager.
 * Restructuring with route groups lets us match that on the frontend without
 * mixed-role rendering inside individual page files.
 *
 * Sidebar items are role-aware: owners see the full org portal; managers only
 * see the items they can actually use (currently just WhatsApp).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  FiHome,
  FiUsers,
  FiPhone,
  FiMessageSquare,
  FiSettings,
  FiLogOut,
  FiUserCheck,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { Sidebar, type NavItem } from '@/components/layout';
import { SocketProvider } from '@/lib/providers/SocketProvider';
import { useOrgRealtimeSync } from '@/lib/hooks/useOrgRealtimeSync';
import { useRealtimeTriageSync } from '@/lib/hooks/useRealtimeTriageSync';
import { useAuthStore } from '@/lib/stores/auth';
import { getDefaultRouteForRole } from '@/lib/utils/routing';
import { ForcePasswordChange } from '@/components/auth/ForcePasswordChange';

interface OrgNavItem extends NavItem {
  /** Roles allowed to see this item. Defaults to owner-only. */
  roles?: Array<'owner' | 'manager'>;
}

const orgNavItems: OrgNavItem[] = [
  { label: 'Dashboard', href: '/org', icon: <FiHome className="w-5 h-5" />, roles: ['owner'] },
  { label: 'Users', href: '/org/users', icon: <FiUsers className="w-5 h-5" />, roles: ['owner'] },
  {
    label: 'Numbers',
    href: '/org/numbers',
    icon: <FiPhone className="w-5 h-5" />,
    roles: ['owner'],
  },
  {
    label: 'SMS Campaign',
    href: '/org/sms-campaign',
    icon: <FiMessageSquare className="w-5 h-5" />,
    roles: ['owner'],
  },
  {
    label: 'Customers',
    href: '/org/customers',
    icon: <FiUserCheck className="w-5 h-5" />,
    roles: ['owner', 'manager'],
  },
  {
    label: 'WhatsApp',
    href: '/org/whatsapp',
    icon: <FaWhatsapp className="w-5 h-5" />,
    roles: ['owner', 'manager'],
  },
  {
    label: 'Settings',
    href: '/org/settings',
    icon: <FiSettings className="w-5 h-5" />,
    roles: ['owner'],
  },
];

const ALLOWED_ROLES = new Set(['owner', 'manager']);

export default function OrgLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, _hasHydrated, checkAuth, logout } = useAuthStore();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isValidating, setIsValidating] = useState(true);

  useEffect(() => {
    if (!_hasHydrated) return;

    const validateSession = async () => {
      if (isAuthenticated) {
        try {
          await checkAuth();
        } catch {
          // Session invalid, redirect handled by next effect
        }
      }
      setIsValidating(false);
    };

    validateSession();
  }, [_hasHydrated, isAuthenticated, checkAuth]);

  useEffect(() => {
    if (isValidating || isLoading) return;

    if (!isAuthenticated) {
      router.replace('/login');
    } else if (!user?.role || !ALLOWED_ROLES.has(user.role)) {
      router.replace(getDefaultRouteForRole(user?.role));
    }
  }, [isAuthenticated, user, isLoading, isValidating, router]);

  const visibleNavItems = useMemo(() => {
    if (!user?.role) return [];
    return orgNavItems.filter((item) => {
      if (!item.roles) return true;
      return item.roles.includes(user.role as 'owner' | 'manager');
    });
  }, [user?.role]);

  const isAuthorized = !!user?.role && ALLOWED_ROLES.has(user.role);

  if (!_hasHydrated || isValidating || isLoading || !isAuthenticated || !isAuthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[var(--primary-600)] border-t-transparent" />
      </div>
    );
  }

  return (
    <SocketProvider>
      <OrgRealtimeSync />
      <div className="min-h-screen bg-[var(--background)] flex">
        <Sidebar
          items={visibleNavItems}
          title="Organization"
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
          footer={
            <button
              onClick={() => logout()}
              className="flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:text-red-600 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors w-full"
            >
              <FiLogOut className="w-4 h-4" />
              {!sidebarCollapsed && 'Logout'}
            </button>
          }
        />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6">{children}</div>
        </main>
        {/* Force first-login password change (system/admin-set password) */}
        <ForcePasswordChange />
      </div>
    </SocketProvider>
  );
}

/** Must be inside SocketProvider */
function OrgRealtimeSync() {
  useOrgRealtimeSync();
  // Live triage-arrival toast + Triage-tab badge — mounted here so the
  // counter keeps growing across navigation inside the org shell.
  useRealtimeTriageSync();
  return null;
}
