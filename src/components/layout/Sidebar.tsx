'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils/cn';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';

export interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: string | number;
}

interface SidebarProps {
  items: NavItem[];
  title: string;
  logo?: React.ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  footer?: React.ReactNode;
}

export const Sidebar: React.FC<SidebarProps> = ({
  items,
  title,
  logo,
  collapsed = false,
  onToggle,
  footer,
}) => {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        // Hidden on mobile (the MobileBottomNav takes over); flex column on md+.
        // h-dvh (not h-screen) so it tracks the real viewport on mobile browsers.
        'hidden md:flex h-dvh bg-[var(--sidebar-bg)] border-r border-[var(--border)] flex-col transition-all duration-300 sticky top-0',
        collapsed ? 'w-16' : 'w-64'
      )}
    >
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-[var(--border)]">
        {!collapsed && (
          <div className="flex items-center gap-3">
            {logo}
            <span className="font-bold text-lg text-[var(--foreground)]">{title}</span>
          </div>
        )}
        {collapsed && logo && <div className="mx-auto">{logo}</div>}
        {onToggle && (
          <button
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            className={cn(
              'p-1.5 rounded-lg hover:bg-[var(--muted)] transition-colors text-[var(--muted-foreground)]',
              collapsed && 'mx-auto'
            )}
          >
            {collapsed ? (
              <FiChevronRight className="w-4 h-4" aria-hidden="true" />
            ) : (
              <FiChevronLeft className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main navigation">
        {items.map((item) => {
          // Check if this item matches the current path
          const matchesPath = pathname === item.href || pathname.startsWith(`${item.href}/`);

          // Only mark as active if no other item is a more specific match
          // This prevents /phone from being active when on /phone/messages
          const hasMoreSpecificMatch = items.some(
            (other) =>
              other.href !== item.href &&
              other.href.startsWith(`${item.href}/`) &&
              (pathname === other.href || pathname.startsWith(`${other.href}/`))
          );

          const isActive = matchesPath && !hasMoreSpecificMatch;

          return (
            <Link
              key={item.href}
              href={item.href}
              // In dev, prefetching every sidebar link compiles all ~15 routes
              // on-demand at once (8-12s each) → a 60-90s compile storm. Disable
              // prefetch in dev only; production keeps Next's default prefetch.
              prefetch={process.env.NODE_ENV === 'development' ? false : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200',
                isActive
                  ? 'bg-[var(--primary-600)] text-white shadow-md'
                  : 'text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]',
                collapsed && 'justify-center px-2'
              )}
              title={collapsed ? item.label : undefined}
            >
              <span className="flex-shrink-0" aria-hidden="true">
                {item.icon}
              </span>
              {!collapsed && (
                <>
                  <span className="flex-1 font-medium">{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={cn(
                        'px-2 py-0.5 text-xs font-semibold rounded-full',
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--primary-100)] text-[var(--primary-700)] dark:bg-[var(--primary-900)] dark:text-[var(--primary-300)]'
                      )}
                      aria-label={`${item.badge} notifications`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      {footer && <div className="p-3 border-t border-[var(--border)]">{footer}</div>}
    </aside>
  );
};
