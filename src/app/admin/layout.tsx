'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  FiPhone,
  FiHome,
  FiUsers,
  FiMonitor,
  FiActivity,
  FiShield,
  FiRefreshCw,
  FiDisc,
  FiVoicemail,
  FiLink,
  FiSettings,
  FiFileText,
  FiBarChart2,
  FiCpu,
  FiPhoneCall,
  FiLock,
  FiBriefcase,
  FiGrid,
  FiDollarSign,
  FiWifi,
  FiEye,
  FiUserPlus,
  FiTag,
  FiInbox,
  FiSliders,
  FiList,
  FiLifeBuoy,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { Sidebar, type NavItem } from '@/components/layout';
import { useAuthStore } from '@/lib/stores';
import { SocketProvider, useSocketEvent } from '@/lib/providers/SocketProvider';
import { SipProvider } from '@/lib/providers';
import { AdminHeader, AdminAlertToast } from '@/components/admin';
import { SupportRingBanner } from '@/components/support/SupportRingBanner';
import { ActiveCallIndicator } from '@/components/phone';
import { ForcePasswordChange } from '@/components/auth/ForcePasswordChange';
import { useAdminRealtimeSync } from '@/lib/hooks/useAdminRealtimeSync';
import { useRealtimeTriageSync } from '@/lib/hooks/useRealtimeTriageSync';
import { usePermissions, PERMISSIONS } from '@/lib/hooks/usePermissions';
import { useWaStatus } from '@/lib/hooks/useWaConversationQueries';
import { CommandPaletteProvider, ThemeLogo } from '@/components/ui';
import { ConfirmProvider, AlertProvider } from '@/lib/hooks';

/**
 * Nav items with permission requirements
 */
interface PermissionNavItem extends NavItem {
  permission?: string | string[];
  permissionMode?: 'all' | 'any';
  adminOnly?: boolean; // Only visible to the platform super admin (legacy name)
  superAdminOnly?: boolean; // Only visible to the platform super admin
  ownerAdmin?: boolean; // Visible to the tenant owner or admin (+ super admin) — mirrors owner/admin backend gates
  requiresWaEnabled?: boolean; // Only visible to managers if their wa_enabled flag is on
}

const adminNavItems: PermissionNavItem[] = [
  {
    label: 'Dashboard',
    href: '/admin',
    icon: <FiHome className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_DASHBOARD,
  },
  {
    label: 'Tenant Access',
    href: '/admin/entitlements',
    icon: <FiSliders className="w-5 h-5" />,
    superAdminOnly: true,
  },
  {
    label: 'Support',
    href: '/admin/support',
    icon: <FiLifeBuoy className="w-5 h-5" />,
    superAdminOnly: true,
  },
  {
    label: 'Live Calls',
    href: '/admin/live-calls',
    icon: <FiPhoneCall className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_LIVE_CALLS,
  },
  {
    label: 'Analytics',
    href: '/admin/analytics',
    icon: <FiBarChart2 className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_ANALYTICS,
  },
  {
    label: 'Users',
    href: '/admin/users',
    icon: <FiUsers className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_USERS,
  },
  {
    label: 'Organizations',
    href: '/admin/organizations',
    icon: <FiBriefcase className="w-5 h-5" />,
    adminOnly: true, // Only admins can manage organizations
  },
  // Self-service signup surfaces. Moved here from the deprecated
  // /superadmin/* shell during the superadmin → admin role merge.
  // Admin-only because authorizing a tenant is a billable action.
  {
    label: 'Signups',
    href: '/admin/signups',
    icon: <FiUserPlus className="w-5 h-5" />,
    adminOnly: true,
  },
  {
    label: 'Signup Reviews',
    href: '/admin/signups/reviews',
    icon: <FiInbox className="w-5 h-5" />,
    adminOnly: true,
  },
  {
    label: 'Plans & Pricing',
    href: '/admin/billing',
    icon: <FiTag className="w-5 h-5" />,
    adminOnly: true,
  },
  {
    label: 'Permissions',
    href: '/admin/permissions',
    icon: <FiLock className="w-5 h-5" />,
    permission: PERMISSIONS.MANAGE_USER_PERMISSIONS,
    superAdminOnly: true, // per-user permission management is platform-only
  },
  {
    label: 'Live Connections',
    href: '/admin/devices',
    icon: <FiMonitor className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_LIVE_CONNECTIONS, // gated by 'liveconnections' module
  },
  {
    label: 'Hardphones',
    href: '/admin/hardphones',
    icon: <FiPhone className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_DEVICES,
    // Gated by the tenant's 'devices' module (VIEW_DEVICES is module-mapped) and
    // org-scoped in the API — a tenant admin sees only their own org's phones.
  },
  {
    label: 'Call Groups',
    href: '/admin/call-groups',
    icon: <FiUsers className="w-5 h-5" />,
    // TODO(backend Phase 2): swap to a dedicated VIEW/MANAGE_RING_GROUPS perm.
    permission: PERMISSIONS.MANAGE_PHONE_NUMBERS,
  },
  {
    label: 'Sessions',
    href: '/admin/sessions',
    icon: <FiActivity className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_SESSIONS,
  },
  {
    label: 'Bans',
    href: '/admin/bans',
    icon: <FiShield className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_BANS,
  },
  {
    label: 'Audit Logs',
    href: '/admin/audit',
    icon: <FiFileText className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_AUDIT_LOGS,
    adminOnly: true, // Only admins can view audit logs
  },
  {
    label: 'System Health',
    href: '/admin/health',
    icon: <FiCpu className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_SYSTEM_HEALTH,
  },
  {
    label: 'Call Health',
    href: '/admin/call-health',
    icon: <FiWifi className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_CALL_HEALTH, // gated by 'callhealth' module (org-scoped)
  },
  {
    label: 'Failover',
    href: '/admin/failover',
    icon: <FiRefreshCw className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_FAILOVER,
  },
  {
    label: 'HA Monitor',
    href: '/admin/ha-monitor',
    icon: <FiGrid className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_FAILOVER,
    adminOnly: true,
  },
  {
    label: 'Recordings',
    href: '/admin/recordings',
    icon: <FiDisc className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_RECORDINGS,
  },
  {
    label: 'Dispositions',
    href: '/admin/dispositions',
    icon: <FiList className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_VOICEMAIL_AUDIT,
  },
  {
    label: 'Voicemail Audit',
    href: '/admin/voicemail-audit',
    icon: <FiVoicemail className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_VOICEMAIL_AUDIT,
  },
  {
    label: 'CRM Webhook',
    href: '/admin/crm-webhook',
    icon: <FiLink className="w-5 h-5" />,
    ownerAdmin: true,
  },
  {
    label: 'Call Settings',
    href: '/admin/call-settings',
    icon: <FiSettings className="w-5 h-5" />,
    ownerAdmin: true,
  },
  {
    label: 'Settings',
    href: '/admin/settings',
    icon: <FiSettings className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_SETTINGS,
  },
  {
    label: 'SMS Providers',
    href: '/admin/sms/providers',
    icon: <FiSettings className="w-5 h-5" />,
    adminOnly: true,
  },
  {
    label: 'SMS Pricing',
    href: '/admin/sms/pricing',
    icon: <FiDollarSign className="w-5 h-5" />,
    adminOnly: true,
  },
  {
    label: 'SMS Usage',
    href: '/admin/sms/usage',
    icon: <FiBarChart2 className="w-5 h-5" />,
    permission: PERMISSIONS.MANAGE_SMS, // gated by the tenant's 'sms' module
  },
  {
    label: 'WA Settings',
    href: '/admin/whatsapp/settings',
    requiresWaEnabled: true, // visible to manager only when their wa_enabled flag is on
    icon: <FaWhatsapp className="w-5 h-5" />,
  },
  {
    label: 'WA Numbers',
    href: '/admin/whatsapp/numbers',
    requiresWaEnabled: true,
    icon: <FiPhone className="w-5 h-5" />,
  },
  {
    label: 'WA Groups',
    href: '/admin/whatsapp/groups',
    requiresWaEnabled: true, // manager-only feature; admin gets redirected away
    icon: <FiUsers className="w-5 h-5" />,
  },
  {
    // WhatsApp call recordings — manager-only, but reachable directly from
    // the main sidebar instead of being buried inside the WA Settings sub-
    // navigation. Same wa_enabled gate as the other manager-only WA items.
    label: 'WA Call Recordings',
    href: '/admin/whatsapp/calls',
    requiresWaEnabled: true,
    icon: <FiDisc className="w-5 h-5" />,
  },
  {
    // WhatsApp manager oversight — read-only cross-agent conversation
    // viewer. Visible to admin AND any manager (admin layout route gate
    // already enforces role). Deliberately NOT gated on `wa_enabled` —
    // that flag governs personal WhatsApp messaging access, but a
    // manager doesn't need to send WhatsApp themselves to supervise
    // their team. The page itself renders a friendly "feature not
    // enabled" stub when both org flags are off, so the link is
    // always-on for eligible roles.
    label: 'WA Oversight',
    href: '/admin/whatsapp/oversight',
    icon: <FiEye className="w-5 h-5" />,
    // Visible to admin + any manager. The backend /oversight/* routes are
    // requireManagerOrAdmin and org-scope by session, and the page renders a
    // friendly stub when the org flags are off — so this must NOT be
    // superAdminOnly (that flag wrongly hid the manager-oversight feature from
    // the very managers it exists for).
  },
  {
    // Customer pool — manager/owner assigns customers to agents. Visible
    // when WA is enabled because that's the channel customers come in
    // through; the workflow doesn't make sense without WA.
    label: 'Customers',
    href: '/admin/customers',
    requiresWaEnabled: true,
    icon: <FiUsers className="w-5 h-5" />,
  },
  {
    label: 'WA Pricing',
    href: '/admin/whatsapp/pricing',
    icon: <FiDollarSign className="w-5 h-5" />,
    adminOnly: true,
  },
  {
    label: 'WA Usage',
    href: '/admin/whatsapp/usage',
    icon: <FiBarChart2 className="w-5 h-5" />,
    permission: PERMISSIONS.VIEW_WHATSAPP, // gated by the tenant's 'whatsapp' module
  },
  {
    label: 'WA Templates',
    href: '/admin/whatsapp/templates',
    icon: <FiFileText className="w-5 h-5" />,
    // Managers (and MANAGE_WHATSAPP-granted admins) manage their OWN org's
    // templates; the page routes the platform super-admin to the legacy global
    // view. Was adminOnly, which wrongly hid it from the managers it's for.
    requiresWaEnabled: true,
  },
];

/**
 * Inner layout component that uses the admin realtime sync hook
 * Must be inside SocketProvider
 */
function AdminLayoutInner({ children }: { children: React.ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const router = useRouter();
  const { logout } = useAuthStore();
  const {
    hasPermission,
    hasAnyPermission,
    isSuperAdmin,
    isAdmin,
    isOwner,
    isLoading: permissionsLoading,
  } = usePermissions();

  // Use admin real-time sync to get alerts
  const { alerts, dismissAlert } = useAdminRealtimeSync();
  // Live triage-arrival toast + Triage-tab badge for managers viewing
  // /admin/customers. Mounted at the layout so the badge counter keeps
  // climbing even while the manager is on a different admin page.
  useRealtimeTriageSync();

  // Per-user WhatsApp enabled flag — gates WA sidebar items for managers.
  const { data: waStatus } = useWaStatus();
  const waEnabled = waStatus?.waEnabled ?? false;

  // Filter nav items based on permissions
  const filteredNavItems = useMemo(() => {
    // Only the platform super admin sees everything.
    if (isSuperAdmin) return adminNavItems;

    // Tenant admin / manager: hide super-admin-only + admin-only items, then
    // filter by permissions (already tenant-entitlement-gated by the backend)
    // + wa_enabled.
    return adminNavItems.filter((item) => {
      if (item.superAdminOnly) return false;
      if (item.adminOnly) return false;
      // Owner/admin config pages (e.g. CRM Webhook): visible to the tenant
      // owner or admin, hidden from managers/agents — mirrors the backend gate.
      if (item.ownerAdmin) return isAdmin || isOwner;
      if (item.requiresWaEnabled && !waEnabled) return false;
      if (!item.permission) return true;

      const permissions = Array.isArray(item.permission) ? item.permission : [item.permission];
      const mode = item.permissionMode || 'all';
      if (mode === 'any') return hasAnyPermission(...permissions);
      return permissions.every((p) => hasPermission(p));
    });
  }, [isSuperAdmin, isAdmin, isOwner, waEnabled, hasPermission, hasAnyPermission]);

  // Route guard: nav-hiding alone doesn't block a user who lands on (or is
  // defaulted to, e.g. /admin) a page they lack permission for — the page
  // still renders its shell and any data from endpoints gated by OTHER
  // permissions. So if the current admin page isn't in the user's allowed
  // nav set, redirect them to the first page they CAN access. This makes the
  // per-manager page toggles actually block the page, not just hide the link.
  const pathname = usePathname();
  useEffect(() => {
    if (isSuperAdmin || permissionsLoading) return;
    // Most specific nav item for the current path (longest matching href).
    const match = adminNavItems
      .filter((it) => pathname === it.href || pathname.startsWith(`${it.href}/`))
      .sort((a, b) => b.href.length - a.href.length)[0];
    if (!match) return; // page has no nav entry (e.g. a detail route) — leave it
    const allowed = filteredNavItems.some((it) => it.href === match.href);
    if (!allowed) {
      router.replace(filteredNavItems[0]?.href || '/phone');
    }
  }, [pathname, filteredNavItems, isSuperAdmin, permissionsLoading, router]);

  // Listen for force logout event from server
  useSocketEvent<{ reason: string }>('force_logout', (data) => {
    console.log('[Auth] Force logout received:', data.reason);
    logout();
    router.push('/');
  });

  return (
    <>
      <div className="min-h-screen bg-[var(--background)] flex">
        <Sidebar
          items={filteredNavItems}
          title="Nuxcall Admin"
          logo={<ThemeLogo alt="Nuxcall" className="w-[72px] h-[72px] object-contain" />}
          collapsed={sidebarCollapsed}
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
        <div className="flex-1 flex flex-col min-h-screen">
          <AdminHeader />
          <main id="main-content" className="flex-1 p-6" role="main" tabIndex={-1}>
            {children}
          </main>
        </div>

        {/* Force first-login password change (system/admin-set password) */}
        <ForcePasswordChange />

        {/* Real-time toast notifications */}
        <AdminAlertToast
          alerts={alerts}
          onDismiss={dismissAlert}
          maxToasts={5}
          autoDismissMs={8000}
        />

        {/* Persistent call indicator for normal incoming calls */}
        {/* Note: Monitoring calls are handled by AdminMonitorPanel in the header */}
        <ActiveCallIndicator />

        {/* Ringing support-inbox banner — super-admins only, persists across admin pages */}
        {isSuperAdmin && <SupportRingBanner />}
      </div>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, user, isLoading, _hasHydrated, checkAuth } = useAuthStore();
  const [isValidating, setIsValidating] = useState(true);

  // Allow admin, superadmin (legacy — migration 022 upgrades these to
  // 'admin' but pre-migration JWTs may still carry the old role), and
  // manager roles to access admin panel.
  const hasAdminAccess =
    user?.role === 'admin' ||
    user?.role === 'super_admin' ||
    user?.role === 'owner' ||
    user?.role === 'manager';

  // Wait for hydration, then validate session with backend
  useEffect(() => {
    if (!_hasHydrated) return;

    const validateSession = async () => {
      if (isAuthenticated) {
        // Validate the session is still valid on the backend
        try {
          await checkAuth();
        } catch {
          // Session invalid, will redirect below
        }
      }
      setIsValidating(false);
    };

    validateSession();
  }, [_hasHydrated, isAuthenticated, checkAuth]);

  // Redirect after validation complete
  useEffect(() => {
    if (isValidating || isLoading) return;

    if (!isAuthenticated) {
      router.replace('/');
    } else if (user && !hasAdminAccess) {
      router.replace('/phone');
    }
  }, [isAuthenticated, user, isLoading, isValidating, router, hasAdminAccess]);

  // Show loading while hydrating or validating
  if (!_hasHydrated || isValidating || isLoading || !isAuthenticated || !hasAdminAccess) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[var(--primary-600)] border-t-transparent" />
      </div>
    );
  }

  return (
    <SocketProvider>
      <SipProvider autoConnect={true} initializeAudio={true}>
        <ConfirmProvider>
          <AlertProvider>
            <CommandPaletteProvider>
              <AdminLayoutInner>{children}</AdminLayoutInner>
            </CommandPaletteProvider>
          </AlertProvider>
        </ConfirmProvider>
      </SipProvider>
    </SocketProvider>
  );
}
