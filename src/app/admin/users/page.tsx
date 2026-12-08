'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  FiSearch,
  FiPlus,
  FiEdit2,
  FiTrash2,
  FiMoreVertical,
  FiCheck,
  FiX,
  FiAlertCircle,
  FiLoader,
  FiRefreshCw,
  FiLock,
  FiShield,
  FiRepeat,
  FiMessageSquare,
  FiPhone,
  FiChevronDown,
  FiDownload,
  FiAlertTriangle,
  FiUser,
} from 'react-icons/fi';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Pagination,
  StyledSelect,
} from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import {
  CreateUserModal,
  EditUserModal,
  PasswordResetModal,
  BanUserModal,
  PhoneTransferModal,
} from '@/components/admin';
import {
  useAdminUsers,
  useDeleteUser,
  useBulkBanUsers,
  useBulkUnbanUsers,
  useBulkEnableSms,
  useBulkDisableSms,
  useBulkEnableAutoDialer,
  useBulkDisableAutoDialer,
  useBulkDeleteUsers,
  useBulkEnableWhatsApp,
  useBulkDisableWhatsApp,
  useExportUsers,
} from '@/lib/hooks';
import { usePagination } from '@/lib/hooks/usePagination';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { formatLocalDate, formatAdminDateTime } from '@/lib/utils/datetime';
import type { AdminUser } from '@/lib/api/services';

/**
 * Memoized user row component for better performance
 */
const UserRow = React.memo(function UserRow({
  user,
  isSelected,
  onSelect,
  onEdit,
  onToggleBan,
  onResetPassword,
  onTransfer,
  onDelete,
  isDeletePending,
}: {
  user: AdminUser;
  isSelected: boolean;
  onSelect: (userId: number, selected: boolean) => void;
  onEdit: (user: AdminUser) => void;
  onToggleBan: (user: AdminUser) => void;
  onResetPassword: (user: AdminUser) => void;
  onTransfer: (user: AdminUser) => void;
  onDelete: (user: AdminUser) => void;
  isDeletePending: boolean;
}) {
  const [showMenu, setShowMenu] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Use fixed positioning with viewport coords so the menu escapes any parent overflow clipping.
  // Menu width = 192px (w-48), height ~210px.
  const toggleMenu = useCallback(() => {
    if (!showMenu && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const menuWidth = 192;
      const menuHeight = 210;
      const padding = 8;

      const spaceAbove = rect.top;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openAbove = spaceBelow < menuHeight + padding && spaceAbove > spaceBelow;

      const top = openAbove
        ? Math.max(padding, rect.top - menuHeight - 4)
        : Math.min(window.innerHeight - menuHeight - padding, rect.bottom + 4);
      const left = Math.max(padding, rect.right - menuWidth);

      setMenuCoords({ top, left });
    }
    setShowMenu((prev) => !prev);
  }, [showMenu]);

  return (
    <tr className="border-b border-[var(--border)] hover:bg-[var(--muted)] transition-colors">
      <td className="py-3 px-4">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => onSelect(user.id, e.target.checked)}
          className="w-4 h-4 rounded border-[var(--border)] text-[var(--primary-600)] focus:ring-[var(--primary-600)]"
          aria-label={`Select ${user.fullName || user.senderPhone}`}
        />
      </td>
      <td className="py-3 px-4 font-medium text-[var(--foreground)]">
        {user.fullName || user.senderPhone}
      </td>
      <td className="py-3 px-4 text-[var(--muted-foreground)]">{user.email}</td>
      <td className="py-3 px-4">
        <span
          className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${
            user.role === 'admin'
              ? 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300'
              : user.role === 'manager'
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                : 'bg-gray-100 text-gray-700 dark:bg-gray-900 dark:text-gray-300'
          }`}
        >
          {user.role}
        </span>
      </td>
      <td className="py-3 px-4 text-[var(--muted-foreground)]">
        {user.organizationName || <span className="text-gray-400 italic">Unassigned</span>}
      </td>
      <td className="py-3 px-4 text-[var(--muted-foreground)] font-mono">{user.extension}</td>
      <td className="py-3 px-4">
        {user.banned ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300">
            <FiX className="w-3 h-3" aria-hidden="true" />
            Banned
          </span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full ${
              user.isActive
                ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                : 'bg-gray-100 text-gray-700 dark:bg-gray-900 dark:text-gray-300'
            }`}
          >
            {user.isActive ? (
              <FiCheck className="w-3 h-3" aria-hidden="true" />
            ) : (
              <FiX className="w-3 h-3" aria-hidden="true" />
            )}
            {user.isActive ? 'Active' : 'Inactive'}
          </span>
        )}
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2" role="group" aria-label="Feature status">
          {/* ACCESSIBILITY: sr-only text for screen readers, visible indicators for sighted users */}
          <span
            className={`w-2 h-2 rounded-full ${user.smsEnabled ? 'bg-green-500' : 'bg-gray-400'}`}
            title={user.smsEnabled ? 'SMS Enabled' : 'SMS Disabled'}
            role="img"
            aria-label={user.smsEnabled ? 'SMS Enabled' : 'SMS Disabled'}
          />
          <span
            className={`w-2 h-2 rounded-full ${user.autoDialerEnabled ? 'bg-blue-500' : 'bg-gray-400'}`}
            title={user.autoDialerEnabled ? 'Auto-Dialer Enabled' : 'Auto-Dialer Disabled'}
            role="img"
            aria-label={user.autoDialerEnabled ? 'Auto-Dialer Enabled' : 'Auto-Dialer Disabled'}
          />
          <span
            className={`w-2 h-2 rounded-full ${user.waEnabled ? 'bg-emerald-500' : 'bg-gray-400'}`}
            title={user.waEnabled ? 'WhatsApp Enabled' : 'WhatsApp Disabled'}
            role="img"
            aria-label={user.waEnabled ? 'WhatsApp Enabled' : 'WhatsApp Disabled'}
          />
        </div>
      </td>
      <td className="py-3 px-4 text-[var(--muted-foreground)]">
        {formatLocalDate(user.createdAt)}
      </td>
      <td className="py-3 px-4 text-[var(--muted-foreground)]">
        {user.lastLogin ? (
          formatAdminDateTime(user.lastLogin)
        ) : (
          <span className="text-gray-400 italic">Never</span>
        )}
      </td>
      <td className="py-3 px-4 text-right">
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${user.fullName || user.senderPhone}`}
            onClick={() => onEdit(user)}
          >
            <FiEdit2 className="w-4 h-4" aria-hidden="true" />
          </Button>
          <div>
            <Button
              ref={triggerRef}
              variant="ghost"
              size="icon-sm"
              aria-label="More options"
              onClick={toggleMenu}
            >
              <FiMoreVertical className="w-4 h-4" aria-hidden="true" />
            </Button>
            {showMenu && menuCoords && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
                <div
                  style={{
                    position: 'fixed',
                    top: `${menuCoords.top}px`,
                    left: `${menuCoords.left}px`,
                  }}
                  className="w-48 rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-lg z-50"
                >
                  <div className="py-1">
                    <button
                      className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                      onClick={() => {
                        setShowMenu(false);
                        onResetPassword(user);
                      }}
                    >
                      <FiLock className="w-4 h-4" />
                      Reset Password
                    </button>
                    <button
                      className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                      onClick={() => {
                        setShowMenu(false);
                        onToggleBan(user);
                      }}
                    >
                      <FiShield className="w-4 h-4" />
                      {user.banned ? 'Unban User' : 'Ban User'}
                    </button>
                    <button
                      className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                      onClick={() => {
                        setShowMenu(false);
                        onTransfer(user);
                      }}
                    >
                      <FiRepeat className="w-4 h-4" />
                      Transfer to New User
                    </button>
                    <div className="border-t border-[var(--border)] my-1" />
                    <button
                      className="w-full px-4 py-2 text-left text-sm text-[var(--danger)] hover:bg-[var(--muted)] flex items-center gap-2"
                      onClick={() => {
                        setShowMenu(false);
                        onDelete(user);
                      }}
                      disabled={isDeletePending}
                    >
                      <FiTrash2 className="w-4 h-4" />
                      Delete User
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
});

// Bulk actions dropdown
interface BulkActionsProps {
  selectedCount: number;
  onBan: () => void;
  onUnban: () => void;
  onEnableSms: () => void;
  onDisableSms: () => void;
  onEnableAutoDialer: () => void;
  onDisableAutoDialer: () => void;
  onEnableWhatsApp: () => void;
  onDisableWhatsApp: () => void;
  onDelete: () => void;
  isLoading: boolean;
}

function BulkActionsDropdown({
  selectedCount,
  onBan,
  onUnban,
  onEnableSms,
  onDisableSms,
  onEnableAutoDialer,
  onDisableAutoDialer,
  onEnableWhatsApp,
  onDisableWhatsApp,
  onDelete,
  isLoading,
}: BulkActionsProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (selectedCount === 0) return null;

  return (
    <div className="relative">
      <Button
        variant="outline"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading}
        className="flex items-center gap-2"
      >
        {isLoading ? (
          <FiLoader className="w-4 h-4 animate-spin" />
        ) : (
          <>
            Bulk Actions ({selectedCount})
            <FiChevronDown className="w-4 h-4" />
          </>
        )}
      </Button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute left-0 mt-1 w-56 rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-lg z-50">
            <div className="py-1">
              <div className="px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] uppercase">
                Status
              </div>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onBan();
                }}
              >
                <FiShield className="w-4 h-4 text-red-500" />
                Ban Selected
              </button>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onUnban();
                }}
              >
                <FiCheck className="w-4 h-4 text-green-500" />
                Unban Selected
              </button>

              <div className="border-t border-[var(--border)] my-1" />

              <div className="px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] uppercase">
                SMS
              </div>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onEnableSms();
                }}
              >
                <FiMessageSquare className="w-4 h-4 text-green-500" />
                Enable SMS
              </button>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onDisableSms();
                }}
              >
                <FiMessageSquare className="w-4 h-4 text-gray-400" />
                Disable SMS
              </button>

              <div className="border-t border-[var(--border)] my-1" />

              <div className="px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] uppercase">
                Auto-Dialer
              </div>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onEnableAutoDialer();
                }}
              >
                <FiPhone className="w-4 h-4 text-green-500" />
                Enable Auto-Dialer
              </button>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onDisableAutoDialer();
                }}
              >
                <FiPhone className="w-4 h-4 text-gray-400" />
                Disable Auto-Dialer
              </button>

              <div className="border-t border-[var(--border)] my-1" />

              <div className="px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] uppercase">
                WhatsApp
              </div>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onEnableWhatsApp();
                }}
              >
                <FiMessageSquare className="w-4 h-4 text-emerald-500" />
                Enable WhatsApp
              </button>
              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onDisableWhatsApp();
                }}
              >
                <FiMessageSquare className="w-4 h-4 text-gray-400" />
                Disable WhatsApp
              </button>

              <div className="border-t border-[var(--border)] my-1" />

              <button
                className="w-full px-4 py-2 text-left text-sm text-[var(--danger)] hover:bg-[var(--muted)] flex items-center gap-2"
                onClick={() => {
                  setIsOpen(false);
                  onDelete();
                }}
              >
                <FiTrash2 className="w-4 h-4" />
                Delete Selected
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const DATA_CLEANUP_ITEMS = [
  { icon: FiPhone, label: 'Call History', color: 'text-blue-500' },
  { icon: FiMessageSquare, label: 'SMS Messages', color: 'text-green-500' },
  { icon: FiUser, label: 'Contacts & Blocked Numbers', color: 'text-purple-500' },
  { icon: FiPhone, label: 'Voicemails & Recordings', color: 'text-orange-500' },
  { icon: FiMessageSquare, label: 'SMS Groups', color: 'text-teal-500' },
  { icon: FiShield, label: 'SIP Extension & Inbound DID', color: 'text-red-500' },
];

function DeleteUserModal({
  user,
  onClose,
  onConfirm,
  loading,
}: {
  user: AdminUser | null;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  const [confirmName, setConfirmName] = useState('');

  useEffect(() => {
    if (!user) setConfirmName('');
  }, [user]);

  if (!user) return null;

  const displayName = user.fullName || user.senderPhone || '';
  const canConfirm = confirmName.toLowerCase() === displayName.toLowerCase();

  return (
    <Modal isOpen={!!user} onClose={onClose} title="Delete User" size="lg">
      <div className="space-y-4">
        {/* Warning banner */}
        <div className="flex items-start gap-3 p-3 rounded-lg bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800">
          <FiAlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-200">Permanent Deletion</p>
            <p className="text-sm text-red-600 dark:text-red-400 mt-0.5">
              This will permanently delete the user account and all associated data. This action
              cannot be undone.
            </p>
          </div>
        </div>

        {/* User info card */}
        <div className="flex items-center gap-3 p-3 rounded-lg bg-[var(--muted)] border border-[var(--border)]">
          <div className="w-10 h-10 rounded-full bg-[var(--primary)] flex items-center justify-center text-white font-medium">
            {(user.fullName || user.senderPhone || '?')[0].toUpperCase()}
          </div>
          <div>
            <p className="font-medium text-[var(--foreground)]">{user.fullName || 'No Name'}</p>
            <p className="text-sm text-[var(--muted-foreground)]">
              {user.senderPhone} {user.extension ? `| Ext. ${user.extension}` : ''}
            </p>
          </div>
        </div>

        {/* Data cleanup checklist */}
        <div>
          <p className="text-sm font-medium text-[var(--foreground)] mb-2">
            The following data will be permanently deleted:
          </p>
          <div className="space-y-1.5">
            {DATA_CLEANUP_ITEMS.map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]"
              >
                <item.icon className={`w-4 h-4 ${item.color}`} />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Type to confirm */}
        <div>
          <label className="block text-sm text-[var(--muted-foreground)] mb-1">
            Type <span className="font-semibold text-[var(--foreground)]">{displayName}</span> to
            confirm:
          </label>
          <Input
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={displayName}
            autoFocus
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <Button variant="outline" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={!canConfirm || loading}>
          {loading ? (
            <FiLoader className="w-4 h-4 animate-spin mr-2" />
          ) : (
            <FiTrash2 className="w-4 h-4 mr-2" />
          )}
          Delete User
        </Button>
      </div>
    </Modal>
  );
}

function BulkDeleteModal({
  isOpen,
  selectedCount,
  onClose,
  onConfirm,
  loading,
}: {
  isOpen: boolean;
  selectedCount: number;
  onClose: () => void;
  onConfirm: () => void;
  loading: boolean;
}) {
  const [confirmText, setConfirmText] = useState('');

  useEffect(() => {
    if (!isOpen) setConfirmText('');
  }, [isOpen]);

  const confirmPhrase = `delete ${selectedCount}`;
  const canConfirm = confirmText.toLowerCase() === confirmPhrase;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Delete Multiple Users" size="lg">
      <div className="space-y-4">
        {/* Warning banner */}
        <div className="flex items-start gap-3 p-3 rounded-lg bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800">
          <FiAlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-200">
              Bulk Permanent Deletion
            </p>
            <p className="text-sm text-red-600 dark:text-red-400 mt-0.5">
              This will permanently delete {selectedCount} user account(s) and all associated data.
              Admin users will be skipped.
            </p>
          </div>
        </div>

        {/* Data cleanup checklist */}
        <div>
          <p className="text-sm font-medium text-[var(--foreground)] mb-2">
            For each user, the following will be deleted:
          </p>
          <div className="space-y-1.5">
            {DATA_CLEANUP_ITEMS.map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]"
              >
                <item.icon className={`w-4 h-4 ${item.color}`} />
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Type to confirm */}
        <div>
          <label className="block text-sm text-[var(--muted-foreground)] mb-1">
            Type <span className="font-semibold text-[var(--foreground)]">{confirmPhrase}</span> to
            confirm:
          </label>
          <Input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={confirmPhrase}
            autoFocus
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <Button variant="outline" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={!canConfirm || loading}>
          {loading ? (
            <FiLoader className="w-4 h-4 animate-spin mr-2" />
          ) : (
            <FiTrash2 className="w-4 h-4 mr-2" />
          )}
          Delete {selectedCount} User(s)
        </Button>
      </div>
    </Modal>
  );
}

export default function UsersPage() {
  // Pagination state
  const pagination = usePagination({ initialPageSize: 20 });

  // Check if user is admin (for showing Add User button)
  const { isAdmin } = usePermissions();

  // Search state with debounce
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Status filter. Wired to the backend's existing `banned` param:
  //   'active' -> banned=false (non-banned users), 'banned' -> banned=true, 'all' -> unset.
  // Server-side so it stays correct across pagination.
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'banned'>('all');

  // Selection state
  const [selectedUserIds, setSelectedUserIds] = useState<Set<number>>(new Set());

  // Modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editUserId, setEditUserId] = useState<number | null>(null);
  const [passwordResetUser, setPasswordResetUser] = useState<AdminUser | null>(null);
  const [banUser, setBanUser] = useState<AdminUser | null>(null);
  const [transferUserId, setTransferUserId] = useState<number | null>(null);
  const [deleteUser, setDeleteUser] = useState<AdminUser | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      pagination.goToPage(1);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.goToPage is stable from usePagination hook
  }, [searchQuery]);

  const { data, isLoading, error, isFetching, refetch } = useAdminUsers({
    page: pagination.page,
    limit: pagination.pageSize,
    search: debouncedSearch || undefined,
    banned: statusFilter === 'all' ? undefined : statusFilter === 'banned',
  });

  // Reset to page 1 whenever the status filter changes so results stay in range.
  const handleStatusFilterChange = useCallback(
    (value: string) => {
      setStatusFilter(value as 'all' | 'active' | 'banned');
      pagination.goToPage(1);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.goToPage is stable from usePagination hook
    []
  );

  // Update pagination total when data changes
  useEffect(() => {
    if (data?.meta) {
      pagination.setTotalItems(data.meta.total);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.setTotalItems is stable from usePagination hook
  }, [data?.meta]);

  // Track data version to clear selection when data changes (avoids setState in effect)
  const [trackedDataVersion, setTrackedDataVersion] = useState<string | null>(null);
  const currentDataVersion = data ? `${data.meta?.page}-${data.meta?.total}` : null;

  // Clear selection when data version changes (render-time logic, not effect)
  if (currentDataVersion !== trackedDataVersion) {
    setTrackedDataVersion(currentDataVersion);
    if (selectedUserIds.size > 0) {
      setSelectedUserIds(new Set());
    }
  }

  const deleteUserMutation = useDeleteUser();
  const bulkBanMutation = useBulkBanUsers();
  const bulkUnbanMutation = useBulkUnbanUsers();
  const bulkEnableSmsMutation = useBulkEnableSms();
  const bulkDisableSmsMutation = useBulkDisableSms();
  const bulkEnableAutoDialerMutation = useBulkEnableAutoDialer();
  const bulkDisableAutoDialerMutation = useBulkDisableAutoDialer();
  const bulkDeleteMutation = useBulkDeleteUsers();
  const bulkEnableWhatsAppMutation = useBulkEnableWhatsApp();
  const bulkDisableWhatsAppMutation = useBulkDisableWhatsApp();
  const exportUsersMutation = useExportUsers();

  // Memoize users array for stable reference in callbacks
  const users = useMemo(() => data?.users ?? [], [data?.users]);

  const isBulkLoading =
    bulkBanMutation.isPending ||
    bulkUnbanMutation.isPending ||
    bulkEnableSmsMutation.isPending ||
    bulkDisableSmsMutation.isPending ||
    bulkEnableAutoDialerMutation.isPending ||
    bulkDisableAutoDialerMutation.isPending ||
    bulkEnableWhatsAppMutation.isPending ||
    bulkDisableWhatsAppMutation.isPending ||
    bulkDeleteMutation.isPending;

  // Selection handlers
  const handleSelectUser = useCallback((userId: number, selected: boolean) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (selected) {
        next.add(userId);
      } else {
        next.delete(userId);
      }
      return next;
    });
  }, []);

  const handleSelectAll = useCallback(
    (selected: boolean) => {
      if (selected) {
        setSelectedUserIds(new Set(users.map((u) => u.id)));
      } else {
        setSelectedUserIds(new Set());
      }
    },
    [users]
  );

  const isAllSelected = useMemo(() => {
    return users.length > 0 && users.every((u) => selectedUserIds.has(u.id));
  }, [users, selectedUserIds]);

  const isSomeSelected = useMemo(() => {
    return users.some((u) => selectedUserIds.has(u.id));
  }, [users, selectedUserIds]);

  // Bulk operation handlers
  const handleBulkBan = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkBanMutation.mutateAsync({ userIds });
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkBanMutation]);

  const handleBulkUnban = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkUnbanMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkUnbanMutation]);

  const handleBulkEnableSms = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkEnableSmsMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkEnableSmsMutation]);

  const handleBulkDisableSms = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkDisableSmsMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkDisableSmsMutation]);

  const handleBulkEnableAutoDialer = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkEnableAutoDialerMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkEnableAutoDialerMutation]);

  const handleBulkDisableAutoDialer = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkDisableAutoDialerMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkDisableAutoDialerMutation]);

  const handleBulkEnableWhatsApp = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkEnableWhatsAppMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkEnableWhatsAppMutation]);

  const handleBulkDisableWhatsApp = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkDisableWhatsAppMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
  }, [selectedUserIds, bulkDisableWhatsAppMutation]);

  const handleBulkDeleteConfirm = useCallback(async () => {
    const userIds = Array.from(selectedUserIds);
    await bulkDeleteMutation.mutateAsync(userIds);
    setSelectedUserIds(new Set());
    setBulkDeleteConfirm(false);
  }, [selectedUserIds, bulkDeleteMutation]);

  // Individual handlers
  const handleEdit = useCallback((user: AdminUser) => {
    setEditUserId(user.id);
  }, []);

  const handleResetPassword = useCallback((user: AdminUser) => {
    setPasswordResetUser(user);
  }, []);

  const handleToggleBan = useCallback((user: AdminUser) => {
    setBanUser(user);
  }, []);

  const handleTransfer = useCallback((user: AdminUser) => {
    setTransferUserId(user.id);
  }, []);

  const handleDeleteClick = useCallback((user: AdminUser) => {
    setDeleteUser(user);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleteUser) return;
    try {
      await deleteUserMutation.mutateAsync(deleteUser.id);
      setDeleteUser(null);
    } catch (err) {
      console.error('Failed to delete user:', err);
    }
  }, [deleteUser, deleteUserMutation]);

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleModalSuccess = useCallback(() => {
    refetch();
  }, [refetch]);

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <FiAlertCircle
            className="w-12 h-12 text-[var(--danger)] mx-auto mb-4"
            aria-hidden="true"
          />
          <p className="text-[var(--danger)]">Failed to load users</p>
          <p className="text-sm text-[var(--muted-foreground)] mt-2">
            {error instanceof Error ? error.message : 'Unknown error'}
          </p>
          <Button onClick={handleRefresh} className="mt-4">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">Users</h1>
          <p className="text-[var(--muted-foreground)] mt-1">
            Manage user accounts and permissions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => exportUsersMutation.mutate({ search: debouncedSearch || undefined })}
            disabled={exportUsersMutation.isPending}
            aria-label="Export users to CSV"
          >
            {exportUsersMutation.isPending ? (
              <FiLoader className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <FiDownload className="w-4 h-4" aria-hidden="true" />
            )}
            Export CSV
          </Button>
          {isAdmin && (
            <Button onClick={() => setCreateModalOpen(true)} aria-label="Add new user">
              <FiPlus className="w-4 h-4" aria-hidden="true" />
              Add User
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <CardTitle>
                All Users
                {data?.meta && (
                  <span className="text-sm font-normal text-[var(--muted-foreground)] ml-2">
                    ({data.meta.total})
                  </span>
                )}
              </CardTitle>
              <BulkActionsDropdown
                selectedCount={selectedUserIds.size}
                onBan={handleBulkBan}
                onUnban={handleBulkUnban}
                onEnableSms={handleBulkEnableSms}
                onDisableSms={handleBulkDisableSms}
                onEnableAutoDialer={handleBulkEnableAutoDialer}
                onDisableAutoDialer={handleBulkDisableAutoDialer}
                onEnableWhatsApp={handleBulkEnableWhatsApp}
                onDisableWhatsApp={handleBulkDisableWhatsApp}
                onDelete={() => setBulkDeleteConfirm(true)}
                isLoading={isBulkLoading}
              />
            </div>
            <div className="flex items-center gap-2">
              <StyledSelect
                className="w-auto min-w-[130px]"
                value={statusFilter}
                onChange={handleStatusFilterChange}
                aria-label="Filter users by status"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="banned">Banned</option>
              </StyledSelect>
              <div className="w-72">
                <Input
                  placeholder="Search users..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  leftIcon={<FiSearch className="w-4 h-4" aria-hidden="true" />}
                  aria-label="Search users"
                />
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={handleRefresh}
                disabled={isFetching}
                aria-label="Refresh users"
              >
                <FiRefreshCw
                  className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading && users.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <FiLoader className="w-8 h-8 animate-spin text-[var(--primary)]" aria-hidden="true" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12 text-[var(--muted-foreground)]">
              {searchQuery || statusFilter !== 'all'
                ? 'No users found matching your filters'
                : 'No users found'}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <caption className="sr-only">
                    User management table. {users.length} users displayed
                    {searchQuery ? ` matching "${searchQuery}"` : ''}.
                  </caption>
                  <thead>
                    <tr className="border-b border-[var(--border)]">
                      <th className="text-left py-3 px-4">
                        <input
                          type="checkbox"
                          checked={isAllSelected}
                          ref={(el) => {
                            if (el) el.indeterminate = isSomeSelected && !isAllSelected;
                          }}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                          className="w-4 h-4 rounded border-[var(--border)] text-[var(--primary-600)] focus:ring-[var(--primary-600)]"
                          aria-label="Select all users"
                        />
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Full Name
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Email
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Role
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Organization
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Extension
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Status
                      </th>
                      <th
                        className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]"
                        title="SMS / Auto-Dialer"
                      >
                        Features
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Created
                      </th>
                      <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Last Login
                      </th>
                      <th className="text-right py-3 px-4 font-medium text-[var(--muted-foreground)]">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <UserRow
                        key={user.id}
                        user={user}
                        isSelected={selectedUserIds.has(user.id)}
                        onSelect={handleSelectUser}
                        onEdit={handleEdit}
                        onToggleBan={handleToggleBan}
                        onResetPassword={handleResetPassword}
                        onTransfer={handleTransfer}
                        onDelete={handleDeleteClick}
                        isDeletePending={deleteUserMutation.isPending}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {data?.meta && data.meta.totalPages > 1 && (
                <div className="mt-6 border-t border-[var(--border)] pt-4">
                  <Pagination
                    page={pagination.page}
                    totalPages={pagination.totalPages}
                    pageSize={pagination.pageSize}
                    totalItems={pagination.totalItems}
                    hasNextPage={pagination.hasNextPage}
                    hasPreviousPage={pagination.hasPreviousPage}
                    pageRange={pagination.pageRange}
                    onPageChange={pagination.goToPage}
                    onPageSizeChange={pagination.setPageSize}
                    disabled={isFetching}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Modals */}
      <CreateUserModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={handleModalSuccess}
      />

      <EditUserModal
        isOpen={editUserId !== null}
        onClose={() => setEditUserId(null)}
        userId={editUserId}
        onSuccess={handleModalSuccess}
      />

      <PasswordResetModal
        isOpen={passwordResetUser !== null}
        onClose={() => setPasswordResetUser(null)}
        user={passwordResetUser}
        onSuccess={handleModalSuccess}
      />

      <BanUserModal
        isOpen={banUser !== null}
        onClose={() => setBanUser(null)}
        user={banUser}
        onSuccess={handleModalSuccess}
      />

      <PhoneTransferModal
        isOpen={transferUserId !== null}
        onClose={() => setTransferUserId(null)}
        sourceUserId={transferUserId}
        onSuccess={handleModalSuccess}
      />

      <DeleteUserModal
        user={deleteUser}
        onClose={() => setDeleteUser(null)}
        onConfirm={handleDeleteConfirm}
        loading={deleteUserMutation.isPending}
      />

      <BulkDeleteModal
        isOpen={bulkDeleteConfirm}
        selectedCount={selectedUserIds.size}
        onClose={() => setBulkDeleteConfirm(false)}
        onConfirm={handleBulkDeleteConfirm}
        loading={bulkDeleteMutation.isPending}
      />
    </div>
  );
}
