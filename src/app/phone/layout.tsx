'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  FiPhone,
  FiMessageSquare,
  FiUsers,
  FiVoicemail,
  FiDisc,
  FiZap,
  FiSettings,
  FiClock,
  FiSend,
  FiHelpCircle,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { Sidebar, Header, MobileBottomNav, type NavItem } from '@/components/layout';
import { useAuthStore } from '@/lib/stores';
import { isActiveCallState } from '@/lib/sip/call-states';
import { QueryProvider, SipProvider } from '@/lib/providers';
import { SocketProvider, useSocketEvent } from '@/lib/providers/SocketProvider';
import { ContactLookupProvider } from '@/lib/providers/ContactLookupProvider';
import { useRealtimeSync, ConfirmProvider, AlertProvider, useBlockedContacts } from '@/lib/hooks';
import { useDndStatus } from '@/lib/hooks/useUserSettings';
// Engine router (SIP.js or LiveKit, whichever is active) — see lib/call/call-engine.
import { callEngine as sipManager } from '@/lib/call/call-engine';
import { phonesMatch, isOwnNumber } from '@/lib/utils/phone';
import { ToastContainer } from '@/components/ui/Toast';
import { ForcePasswordChange } from '@/components/auth/ForcePasswordChange';
import { RichNotificationContainer } from '@/components/ui/RichNotification';
import { motion, useAnimationControls } from 'framer-motion';
import {
  ActiveCallIndicator,
  CallPipWindow,
  MonitoringAlert,
  DispositionModal,
} from '@/components/phone';
import { WaCallProvider } from '@/lib/providers/WaCallProvider';
import { WaCallFloatingPanel } from '@/components/phone/WaCallFloatingPanel';
import { RobotMascot } from '@/components/phone/RobotMascot';
import { useSipStore } from '@/lib/stores/sip';
import {
  SipErrorBoundary,
  KeyboardShortcutsModal,
  CommandPaletteProvider,
  ThemeLogo,
} from '@/components/ui';
import {
  useKeyboardShortcuts,
  useShortcutsModal,
  CALL_SHORTCUTS,
} from '@/lib/hooks/useKeyboardShortcuts';
import { usePermissions, PERMISSIONS } from '@/lib/hooks/usePermissions';
import { NotSubscribed } from '@/components/NotSubscribed';

const userNavItems: NavItem[] = [
  { label: 'Phone', href: '/phone', icon: <FiPhone className="w-5 h-5" /> },
  { label: 'History', href: '/phone/history', icon: <FiClock className="w-5 h-5" /> },
  { label: 'Messages', href: '/phone/messages', icon: <FiMessageSquare className="w-5 h-5" /> },
  {
    label: 'WhatsApp',
    href: '/phone/whatsapp',
    icon: <FaWhatsapp className="w-5 h-5 text-green-500" />,
  },
  {
    label: 'WA Calls',
    href: '/phone/whatsapp-calls',
    icon: <FiPhone className="w-5 h-5 text-green-500" />,
  },
  { label: 'Contacts', href: '/phone/contacts', icon: <FiUsers className="w-5 h-5" /> },
  { label: 'Voicemail', href: '/phone/voicemail', icon: <FiVoicemail className="w-5 h-5" /> },
  { label: 'Recordings', href: '/phone/recordings', icon: <FiDisc className="w-5 h-5" /> },
  { label: 'AI Auto-Dialer', href: '/phone/auto-dialer', icon: <FiZap className="w-5 h-5" /> },
  { label: 'Bulk SMS', href: '/phone/bulk-sms', icon: <FiSend className="w-5 h-5" /> },
  { label: 'Settings', href: '/phone/settings', icon: <FiSettings className="w-5 h-5" /> },
  { label: 'Support', href: '/phone/support', icon: <FiHelpCircle className="w-5 h-5" /> },
];

// Routes whose feature is gated by a tenant module. When the org isn't
// subscribed to the module, we keep the nav item but show "Not subscribed"
// instead of the feature. Matching is exact-or-subpath, so '/phone/whatsapp'
// never swallows '/phone/whatsapp-calls'.
const GATED_ROUTES: Array<{ prefix: string; module: string; feature: string }> = [
  { prefix: '/phone/whatsapp-calls', module: 'whatsapp', feature: 'WhatsApp Calls' },
  { prefix: '/phone/whatsapp', module: 'whatsapp', feature: 'WhatsApp' },
  { prefix: '/phone/messages', module: 'sms', feature: 'Messages' },
  { prefix: '/phone/bulk-sms', module: 'sms', feature: 'Bulk SMS' },
  { prefix: '/phone/auto-dialer', module: 'autodialer', feature: 'AI Auto-Dialer' },
  { prefix: '/phone/recordings', module: 'recordings', feature: 'Recordings' },
];

/**
 * Gates the current route behind its tenant module. Rendered inside the
 * Query/Socket providers so usePermissions() works. Fail-open: while the
 * entitlements load, children render normally (no "Not subscribed" flash).
 */
function ModuleGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isModuleEnabled, isLoading } = usePermissions();
  const gated = GATED_ROUTES.find(
    (r) => pathname === r.prefix || pathname.startsWith(r.prefix + '/')
  );

  // Non-gated routes render immediately — never block the dialer on entitlements.
  if (!gated) return <>{children}</>;

  // On a gated route, wait for entitlements before rendering so the real feature
  // never flashes before we know whether the tenant is subscribed. Only the
  // first (uncached) load shows this; live toggles refetch without isLoading.
  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--primary-600)] border-t-transparent" />
      </div>
    );
  }

  if (!isModuleEnabled(gated.module)) {
    return <NotSubscribed feature={gated.feature} />;
  }
  return <>{children}</>;
}

/**
 * Blocks a manager whose "Dialer Access" capability has been turned off (by an
 * admin, via the Edit User modal) from the /phone dialer, sending them to the
 * admin panel they still have. Rendered inside the providers so usePermissions()
 * works. Users always keep dialer access, and admins are already redirected out
 * by PhoneLayout, so in practice this only affects a toggled-off manager.
 * Fail-open while permissions load (never flash a redirect on first paint).
 */
function DialerAccessGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { permissions, isLoading, isManager } = usePermissions();
  // FAIL-OPEN, managers-only. The dialer is enabled-by-default for everyone, so
  // we block ONLY on an explicit "off" (the key is present AND === false — i.e.
  // an admin deliberately revoked it). If the key is merely absent (perms still
  // loading, or a cached map from before this permission existed), we do NOT
  // block — guaranteeing no dialer outage during a deploy. Agents (non-manager)
  // are never evaluated. Blocked managers keep the admin panel.
  const blocked = !isLoading && isManager && permissions[PERMISSIONS.VIEW_DIALER] === false;

  useEffect(() => {
    if (blocked) {
      router.replace('/admin');
    }
  }, [blocked, router]);

  if (blocked) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--primary-600)] border-t-transparent" />
      </div>
    );
  }
  return <>{children}</>;
}

// Component that enables real-time cache sync and handles force logout
function RealtimeSyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { logout } = useAuthStore();
  const { disconnect, lines } = useSipStore();

  useRealtimeSync();

  // Listen for force logout event from server (when kicked/banned)
  useSocketEvent<{ reason: string }>('force_logout', (data) => {
    console.log('[Auth] Force logout received:', data.reason);
    // Disconnect SIP (this will end any active calls)
    if (lines.length > 0) {
      disconnect();
    }
    // Then logout and redirect
    logout();
    router.push('/');
  });

  // Listen for notification navigation events (client-side navigation without reload)
  useEffect(() => {
    const handleNavigate = (event: CustomEvent<{ path: string }>) => {
      const { path } = event.detail;
      console.log('[Navigation] Notification navigation to:', path);
      router.push(path);
    };

    window.addEventListener('app:navigate', handleNavigate as EventListener);
    return () => {
      window.removeEventListener('app:navigate', handleNavigate as EventListener);
    };
  }, [router]);

  return <>{children}</>;
}

// Persistent DND + blocked number + phantom fork enforcement for the SIP connection lifetime.
// Subscribes to DND and blocked contacts queries so data is always fresh,
// then wires checkers into the SIP manager via refs (no stale closures).
function CallEnforcementProvider({ children }: { children: React.ReactNode }) {
  const { data: dndStatus } = useDndStatus();
  const { data: blockedContacts } = useBlockedContacts();
  const user = useAuthStore((s) => s.user);

  // Store latest values in refs so SIP manager callbacks always read current data
  const dndRef = React.useRef(dndStatus);
  const blockedRef = React.useRef(blockedContacts);
  const userRef = React.useRef(user);
  dndRef.current = dndStatus;
  blockedRef.current = blockedContacts;
  userRef.current = user;

  useEffect(() => {
    sipManager.setDndChecker(() => {
      return dndRef.current?.enabled ?? false;
    });

    sipManager.setBlockedChecker((number: string) => {
      const blocked = blockedRef.current;
      if (!blocked || blocked.length === 0) return false;
      return blocked.some((b) => phonesMatch(b.phoneNumber, number));
    });

    sipManager.setOwnNumberChecker((number: string) => {
      const u = userRef.current;
      return isOwnNumber(number, u?.senderPhone, u?.phoneNumbers);
    });

    return () => {
      sipManager.setDndChecker(null);
      sipManager.setBlockedChecker(null);
      sipManager.setOwnNumberChecker(null);
    };
  }, []);

  return <>{children}</>;
}

// Keyboard shortcuts provider for the phone app
function KeyboardShortcutsProvider({
  children,
  onShowShortcuts,
}: {
  children: React.ReactNode;
  onShowShortcuts: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { muteCall, unmuteCall, holdCall, unholdCall, endCall, lines, activeLineId } =
    useSipStore();

  // Get active line's state
  const activeLineState = activeLineId !== null ? lines.find((l) => l.id === activeLineId) : null;
  const hasActiveCall =
    activeLineState?.state === 'established' || activeLineState?.state === 'held';
  const isMuted = activeLineState?.isMuted || false;
  const isHeld = activeLineState?.state === 'held';

  // Navigation shortcuts
  const handleNavigatePhone = useCallback(() => router.push('/phone'), [router]);
  const handleNavigateHistory = useCallback(() => router.push('/phone/history'), [router]);
  const handleNavigateMessages = useCallback(() => router.push('/phone/messages'), [router]);
  const handleNavigateContacts = useCallback(() => router.push('/phone/contacts'), [router]);
  const handleNavigateVoicemail = useCallback(() => router.push('/phone/voicemail'), [router]);
  const handleNavigateSettings = useCallback(() => router.push('/phone/settings'), [router]);

  // Call control shortcuts (only active during a call)
  const handleMute = useCallback(() => {
    if (hasActiveCall && activeLineId !== null) {
      if (isMuted) {
        unmuteCall(activeLineId);
      } else {
        muteCall(activeLineId);
      }
    }
  }, [hasActiveCall, activeLineId, isMuted, muteCall, unmuteCall]);

  const handleHold = useCallback(() => {
    if (hasActiveCall && activeLineId !== null) {
      if (isHeld) {
        unholdCall(activeLineId);
      } else {
        holdCall(activeLineId);
      }
    }
  }, [hasActiveCall, activeLineId, isHeld, holdCall, unholdCall]);

  const handleHangUp = useCallback(() => {
    if (hasActiveCall && activeLineId !== null) {
      endCall(activeLineId);
    }
  }, [hasActiveCall, activeLineId, endCall]);

  // Register shortcuts
  useKeyboardShortcuts([
    // Navigation shortcuts (Ctrl/Cmd + number)
    {
      key: '1',
      ctrl: true,
      handler: handleNavigatePhone,
      description: 'Go to Phone',
      category: 'Navigation',
    },
    {
      key: '2',
      ctrl: true,
      handler: handleNavigateHistory,
      description: 'Go to History',
      category: 'Navigation',
    },
    {
      key: '3',
      ctrl: true,
      handler: handleNavigateMessages,
      description: 'Go to Messages',
      category: 'Navigation',
    },
    {
      key: '4',
      ctrl: true,
      handler: handleNavigateContacts,
      description: 'Go to Contacts',
      category: 'Navigation',
    },
    {
      key: '5',
      ctrl: true,
      handler: handleNavigateVoicemail,
      description: 'Go to Voicemail',
      category: 'Navigation',
    },
    {
      key: ',',
      ctrl: true,
      handler: handleNavigateSettings,
      description: 'Go to Settings',
      category: 'Navigation',
    },
    // Call control shortcuts
    {
      ...CALL_SHORTCUTS.mute,
      handler: handleMute,
      disabled: !hasActiveCall,
    },
    {
      ...CALL_SHORTCUTS.hold,
      handler: handleHold,
      disabled: !hasActiveCall,
    },
    {
      key: 'Escape',
      handler: handleHangUp,
      description: 'End call',
      category: 'Call Controls',
      disabled: !hasActiveCall,
    },
    // Help shortcut
    {
      key: '?',
      shift: true,
      handler: onShowShortcuts,
      description: 'Show keyboard shortcuts',
      category: 'Help',
    },
  ]);

  return <>{children}</>;
}

// All available shortcuts for the help modal
const ALL_PHONE_SHORTCUTS = [
  // Navigation
  { key: '1', ctrl: true, description: 'Go to Phone', category: 'Navigation' },
  { key: '2', ctrl: true, description: 'Go to History', category: 'Navigation' },
  { key: '3', ctrl: true, description: 'Go to Messages', category: 'Navigation' },
  { key: '4', ctrl: true, description: 'Go to Contacts', category: 'Navigation' },
  { key: '5', ctrl: true, description: 'Go to Voicemail', category: 'Navigation' },
  { key: ',', ctrl: true, description: 'Go to Settings', category: 'Navigation' },
  // Call Controls
  { key: 'm', description: 'Toggle mute (during call)', category: 'Call Controls' },
  { key: 'h', description: 'Toggle hold (during call)', category: 'Call Controls' },
  { key: 'Escape', description: 'End call (during call)', category: 'Call Controls' },
  // Help
  { key: '?', shift: true, description: 'Show keyboard shortcuts', category: 'Help' },
];

/** Single persistent robot — flies between bottom-right corner and dialpad position */
function LayoutRobot() {
  const pathname = usePathname();
  const { lines, activeLineId } = useSipStore();
  const activeLine = activeLineId !== null ? lines.find((l) => l.id === activeLineId) : null;
  const isInCall = !!activeLine && isActiveCallState(activeLine.state);
  const posControls = useAnimationControls();
  const isPhonePage = pathname === '/phone';
  const prevPage = useRef(pathname);

  useEffect(() => {
    const wasPhonePage = prevPage.current === '/phone';
    prevPage.current = pathname;

    if (isPhonePage && !wasPhonePage) {
      // Flying FROM bottom-right TO dialpad position (top-right of card)
      posControls.start({
        top: 140,
        right: window.innerWidth / 2 - 260,
        scale: 1,
        transition: { type: 'spring', stiffness: 50, damping: 12 },
      });
    } else if (!isPhonePage && wasPhonePage) {
      // Flying FROM dialpad position TO bottom-right corner
      posControls.start({
        top: window.innerHeight - 180,
        right: 16,
        scale: 0.6,
        transition: { type: 'spring', stiffness: 50, damping: 12 },
      });
    } else if (!isPhonePage) {
      // Navigating between non-phone pages — stay in bottom-right
      posControls.start({
        top: window.innerHeight - 180,
        right: 16,
        scale: 0.6,
        transition: { duration: 0.3 },
      });
    }
  }, [pathname, isPhonePage, posControls]);

  // Initial position
  useEffect(() => {
    if (isPhonePage) {
      posControls.set({ top: 140, right: window.innerWidth / 2 - 260, scale: 1, opacity: 0 });
    } else {
      posControls.set({ top: window.innerHeight - 180, right: 16, scale: 0.6, opacity: 0 });
    }
    setTimeout(() => {
      posControls.start({ opacity: 1, transition: { duration: 0.5 } });
    }, 400);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Global idle timer — works on ALL pages
  const [globalIdleSeconds, setGlobalIdleSeconds] = useState(0);
  const globalLastMousePos = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const iv = setInterval(() => setGlobalIdleSeconds((s) => s + 1), 1000);
    const resetIdle = () => setGlobalIdleSeconds(0);
    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - globalLastMousePos.current.x;
      const dy = e.clientY - globalLastMousePos.current.y;
      if (Math.abs(dx) > 30 || Math.abs(dy) > 30) {
        setGlobalIdleSeconds(0);
        globalLastMousePos.current = { x: e.clientX, y: e.clientY };
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('keydown', resetIdle);
    window.addEventListener('click', resetIdle);
    window.addEventListener('scroll', resetIdle, true);
    return () => {
      clearInterval(iv);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('keydown', resetIdle);
      window.removeEventListener('click', resetIdle);
      window.removeEventListener('scroll', resetIdle, true);
    };
  }, []);

  // Read page-specific state from globals
  const [digitCount, setDigitCount] = useState(0);
  const [phoneCallState, setPhoneCallState] = useState<
    'idle' | 'dialing' | 'connected' | 'hold' | 'error' | 'ended'
  >('idle');
  // Mirrored from /phone/page.tsx via globalThis.__phoneListDialerActive.
  // When true, the robot is suppressed so the list-dialer campaign panel
  // has the page to itself.
  const [phoneListDialerActive, setPhoneListDialerActive] = useState(false);
  const containerRefProxy = useRef<HTMLDivElement | null>(null);
  const [messagesRobotState, setMessagesRobotState] = useState<any>(null);
  const isMessagesPage = pathname === '/phone/messages';

  useEffect(() => {
    const interval = setInterval(() => {
      if (isPhonePage) {
        setDigitCount((globalThis as any).__phoneDigitCount ?? 0);
        setPhoneCallState((globalThis as any).__phoneCallState ?? 'idle');
        containerRefProxy.current = (globalThis as any).__phoneCardRef ?? null;
        setPhoneListDialerActive(Boolean((globalThis as any).__phoneListDialerActive));
      } else if (isMessagesPage) {
        const raw = (globalThis as any).__messagesRobotState;
        setMessagesRobotState(raw ? { ...raw } : null);
        setDigitCount(0);
        setPhoneListDialerActive(false);
      } else {
        setDigitCount(0);
        setPhoneListDialerActive(false);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [isPhonePage, isMessagesPage]);

  // Build the messagesState for the robot — includes global idle for ALL pages
  const robotMessagesState = isMessagesPage
    ? messagesRobotState
    : globalIdleSeconds >= 15
      ? {
          isTyping: false,
          justSent: false,
          justFailed: false,
          newMessageReceived: false,
          idleSeconds: globalIdleSeconds,
          lastEmoji: null,
          isGroupChat: false,
          hasUnread: false,
          isSending: false,
          longMessage: false,
        }
      : null;

  // Hide the robot while a list-dialer campaign is active — toggled
  // via inline `display:none` rather than `return null` so the
  // framer-motion controls (posControls / opacity) survive the hide
  // cycle. Returning null unmounted the motion.div and the one-shot
  // "initial position" effect that runs on mount didn't re-fire on
  // remount, leaving the robot positioned at opacity:0 even though
  // the conditional flipped back.
  const hideRobot = isPhonePage && phoneListDialerActive;

  return (
    <motion.div
      // Decorative mascot — hidden on mobile (md:block). Its position is
      // JS-computed for the desktop dialpad/card width and has no room on a
      // phone (would land off-screen and collide with the bottom nav).
      className="hidden md:block fixed z-30 pointer-events-none"
      animate={posControls}
      style={hideRobot ? { display: 'none' } : undefined}
    >
      <RobotMascot
        isInCall={!!isInCall}
        compact={!isPhonePage}
        digitCount={isPhonePage ? digitCount : 0}
        callState={isPhonePage ? phoneCallState : 'idle'}
        containerRef={isPhonePage ? containerRefProxy : undefined}
        isRegistered={true}
        messagesState={robotMessagesState}
      />
    </motion.div>
  );
}

export default function PhoneLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { isAuthenticated, isLoading, _hasHydrated, checkAuth, user } = useAuthStore();

  // The dialer is for agents. Platform (super_admin) and tenant (admin) admins
  // have no SIP extension and manage from the admin panel — they don't belong
  // on /phone. Redirect them out (defense-in-depth beyond login routing).
  const isAdminRole = user?.role === 'super_admin' || user?.role === 'admin';
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isValidating, setIsValidating] = useState(true);

  const {
    isOpen: isShortcutsOpen,
    open: openShortcuts,
    close: closeShortcuts,
  } = useShortcutsModal();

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

  // Redirect to login if not authenticated (after validation)
  useEffect(() => {
    if (isValidating || isLoading) return;
    if (!isAuthenticated) {
      router.replace('/');
      return;
    }
    // Admins/super-admins don't use the dialer — send them to the admin panel.
    if (isAdminRole) {
      router.replace('/admin');
    }
  }, [isAuthenticated, isLoading, isValidating, isAdminRole, router]);

  // Show loading while hydrating/validating — and while redirecting an admin
  // role out, so the dialer never flashes for them.
  if (!_hasHydrated || isValidating || isLoading || !isAuthenticated || isAdminRole) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--background)]">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[var(--primary-600)] border-t-transparent" />
      </div>
    );
  }

  return (
    <SocketProvider>
      <SipErrorBoundary
        onError={(error, errorType) => {
          console.error('[Phone Layout] SIP error caught:', errorType, error.message);
        }}
      >
        <SipProvider autoConnect={true} initializeAudio={true}>
          <QueryProvider>
            <ConfirmProvider>
              <AlertProvider>
                <ContactLookupProvider>
                  <RealtimeSyncProvider>
                    <WaCallProvider>
                      <CallEnforcementProvider>
                        <KeyboardShortcutsProvider onShowShortcuts={openShortcuts}>
                          <CommandPaletteProvider>
                            <div className="min-h-dvh bg-[var(--background)] flex">
                              <Sidebar
                                items={userNavItems}
                                title="Nuxcall"
                                logo={
                                  <ThemeLogo
                                    alt="Nuxcall"
                                    className="w-[72px] h-[72px] object-contain"
                                  />
                                }
                                collapsed={sidebarCollapsed}
                                onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
                              />
                              <div className="flex-1 flex flex-col h-dvh overflow-hidden">
                                <Header />
                                <main
                                  id="main-content"
                                  className="flex-1 px-4 pt-2 pb-4 md:px-6 md:pt-2 md:pb-6 overflow-auto min-h-0 relative"
                                  role="main"
                                  tabIndex={-1}
                                >
                                  <DialerAccessGuard>
                                    <ModuleGate>{children}</ModuleGate>
                                  </DialerAccessGuard>
                                  {/* Global robot — shows on all pages except /phone (which has its own interactive robot) */}
                                  <LayoutRobot />
                                </main>
                                {/* Mobile-only bottom nav (hidden at md+, where the Sidebar shows) */}
                                <MobileBottomNav items={userNavItems} />
                              </div>
                            </div>
                            {/* Toast notifications */}
                            <ToastContainer />
                            {/* Force first-login password change (system/admin-set password) */}
                            <ForcePasswordChange />
                            {/* Rich notifications (calls, SMS, voicemail) */}
                            <RichNotificationContainer />
                            {/* Persistent call indicator - shows on all tabs when in a call */}
                            <ActiveCallIndicator />
                            {/* Floating call window (Document PiP) when the user leaves the tab mid-call */}
                            <CallPipWindow />
                            {/* WhatsApp call floating panel - shows on all pages */}
                            <WaCallFloatingPanel />
                            {/* Monitoring alert - shows when admin is monitoring/whispering/barging */}
                            <MonitoringAlert />
                            {/* Post-call disposition prompt (voicemail-QA) */}
                            <DispositionModal />
                            {/* Keyboard shortcuts help modal */}
                            <KeyboardShortcutsModal
                              isOpen={isShortcutsOpen}
                              onClose={closeShortcuts}
                              shortcuts={ALL_PHONE_SHORTCUTS}
                              title="Phone Keyboard Shortcuts"
                            />
                          </CommandPaletteProvider>
                        </KeyboardShortcutsProvider>
                      </CallEnforcementProvider>
                    </WaCallProvider>
                  </RealtimeSyncProvider>
                </ContactLookupProvider>
              </AlertProvider>
            </ConfirmProvider>
          </QueryProvider>
        </SipProvider>
      </SipErrorBoundary>
    </SocketProvider>
  );
}
