'use client';

import React, { useState, useCallback } from 'react';
import { FiPlus, FiTrash2, FiCheck, FiLoader, FiPhone, FiEdit2 } from 'react-icons/fi';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Toggle,
  StyledSelect,
} from '@/components/ui';
import { Modal, ConfirmModal } from '@/components/ui/Modal';
import {
  type OrgUser,
  type CreateOrgUserData,
  type UpdateOrgUserData,
} from '@/lib/api/services/org.service';
import {
  useOrgUsers,
  useOrgNumbers,
  useCreateOrgUser,
  useUpdateOrgUser,
  useDeleteOrgUser,
} from '@/lib/hooks/useOrg';
import { useSetMyUserWaEnabled, useSetMyUserWaPhoneMask } from '@/lib/hooks/useWaOrg';

const UserRow = React.memo(function UserRow({
  user,
  onEdit,
  onDelete,
  onToggleWa,
  onTogglePrivacy,
  waToggleBusy,
  waTogglePending,
  privacyToggleBusy,
  privacyTogglePending,
}: {
  user: OrgUser;
  onEdit: (user: OrgUser) => void;
  onDelete: (user: OrgUser) => void;
  onToggleWa: (user: OrgUser, next: boolean) => void;
  onTogglePrivacy: (user: OrgUser, next: boolean) => void;
  /** True when ANY toggle is in flight — disables all toggles to avoid races */
  waToggleBusy: boolean;
  /** True when THIS row's toggle is the one in flight — show spinner */
  waTogglePending: boolean;
  privacyToggleBusy: boolean;
  privacyTogglePending: boolean;
}) {
  return (
    <tr className="border-b border-[var(--border)] hover:bg-[var(--muted)] transition-colors">
      <td className="py-3 px-4 font-medium text-[var(--foreground)]">{user.fullName}</td>
      <td className="py-3 px-4 text-[var(--muted-foreground)]">{user.email}</td>
      <td className="py-3 px-4 text-[var(--muted-foreground)]">
        {user.role === 'owner' ? (
          <span className="inline-flex items-center gap-1 text-[var(--primary-600)] font-medium">
            Owner
          </span>
        ) : user.role === 'manager' ? (
          <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
            Manager
          </span>
        ) : (
          <span className="capitalize">{user.role}</span>
        )}
      </td>
      <td className="py-3 px-4 font-mono text-sm text-[var(--muted-foreground)]">
        {user.sipUsername || '-'}
      </td>
      <td className="py-3 px-4 font-mono text-sm text-[var(--muted-foreground)]">
        {user.senderPhone || '-'}
      </td>
      <td className="py-3 px-4">
        <span
          className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full ${
            user.status === 'active'
              ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
              : 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300'
          }`}
        >
          <FiCheck className="w-3 h-3" />
          {user.status}
        </span>
      </td>
      <td className="py-3 px-4">
        {user.role !== 'owner' ? (
          <div className="inline-flex items-center gap-2">
            <Toggle
              checked={user.waEnabled}
              onChange={(next) => onToggleWa(user, next)}
              disabled={waToggleBusy}
              size="sm"
              aria-label={`Toggle WhatsApp for ${user.fullName}`}
            />
            {waTogglePending && (
              <FiLoader className="w-3.5 h-3.5 animate-spin text-[var(--muted-foreground)]" />
            )}
          </div>
        ) : (
          <span className="text-xs text-[var(--muted-foreground)]">—</span>
        )}
      </td>
      {/*
        Privacy toggle — only meaningful for agents (role=user). Owners and
        managers always see numbers because they need them to manage
        assignments and triage. Server enforces the same rule, this is just
        UX hygiene so the toggle isn't dangling on rows that can't use it.
      */}
      <td className="py-3 px-4">
        {user.role === 'user' ? (
          <div className="inline-flex items-center gap-2">
            <Toggle
              checked={!!user.waPhoneMaskEnabled}
              onChange={(next) => onTogglePrivacy(user, next)}
              disabled={privacyToggleBusy}
              size="sm"
              aria-label={`Toggle privacy mode for ${user.fullName}`}
            />
            {privacyTogglePending && (
              <FiLoader className="w-3.5 h-3.5 animate-spin text-[var(--muted-foreground)]" />
            )}
          </div>
        ) : (
          <span className="text-xs text-[var(--muted-foreground)]">—</span>
        )}
      </td>
      <td className="py-3 px-4 text-right">
        {user.role !== 'owner' && (
          <div className="inline-flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${user.fullName}`}
              onClick={() => onEdit(user)}
            >
              <FiEdit2 className="w-4 h-4 text-[var(--muted-foreground)]" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${user.fullName}`}
              onClick={() => onDelete(user)}
            >
              <FiTrash2 className="w-4 h-4 text-[var(--danger)]" />
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
});

export default function OrgUsersPage() {
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<OrgUser | null>(null);
  const [editForm, setEditForm] = useState<UpdateOrgUserData & { password?: string }>({});
  const [deleteUser, setDeleteUser] = useState<OrgUser | null>(null);
  const [form, setForm] = useState<CreateOrgUserData>({
    fullName: '',
    email: '',
    password: '',
    senderPhone: '',
    role: 'user',
  });

  const { data, isLoading } = useOrgUsers();
  const { data: orgNumbers = [] } = useOrgNumbers();

  const users = data?.data ?? [];
  const availableNumbers = orgNumbers.filter(
    (n) => n.isActive && (!n.assignedUserId || n.phoneNumber === form.senderPhone)
  );

  const createMutation = useCreateOrgUser();
  const updateMutation = useUpdateOrgUser();
  const deleteMutation = useDeleteOrgUser();
  const toggleWaMutation = useSetMyUserWaEnabled();
  const togglePrivacyMutation = useSetMyUserWaPhoneMask();
  const [pendingWaUserId, setPendingWaUserId] = useState<number | null>(null);
  const [pendingPrivacyUserId, setPendingPrivacyUserId] = useState<number | null>(null);

  const handleTogglePrivacy = useCallback(
    (user: OrgUser, next: boolean) => {
      setPendingPrivacyUserId(user.id);
      togglePrivacyMutation.mutate(
        { userId: user.id, enabled: next },
        { onSettled: () => setPendingPrivacyUserId(null) }
      );
    },
    [togglePrivacyMutation]
  );

  const handleToggleWa = useCallback(
    (user: OrgUser, next: boolean) => {
      setPendingWaUserId(user.id);
      toggleWaMutation.mutate(
        { userId: user.id, enabled: next },
        { onSettled: () => setPendingWaUserId(null) }
      );
    },
    [toggleWaMutation]
  );

  const isFormValid =
    form.fullName && form.email && form.password && form.password.length >= 8 && form.senderPhone;

  const handleEditClick = useCallback((user: OrgUser) => {
    setEditForm({
      fullName: user.fullName,
      email: user.email,
      status: user.status === 'active' ? 'active' : 'inactive',
    });
    setEditUser(user);
  }, []);

  const handleCreateSubmit = useCallback(() => {
    if (!isFormValid) return;
    createMutation.mutate(form, {
      onSuccess: () => {
        setCreateModalOpen(false);
        setForm({ fullName: '', email: '', password: '', senderPhone: '', role: 'user' });
      },
    });
  }, [form, isFormValid, createMutation]);

  const handleEditSubmit = useCallback(() => {
    if (!editUser) return;
    const payload: UpdateOrgUserData = {};
    if (editForm.fullName && editForm.fullName !== editUser.fullName)
      payload.fullName = editForm.fullName;
    if (editForm.email && editForm.email !== editUser.email) payload.email = editForm.email;
    if (editForm.status && editForm.status !== editUser.status) payload.status = editForm.status;
    if (editForm.password) payload.password = editForm.password;
    if (Object.keys(payload).length === 0) {
      setEditUser(null);
      return;
    }
    updateMutation.mutate(
      { id: editUser.id, data: payload },
      {
        onSuccess: () => setEditUser(null),
      }
    );
  }, [editUser, editForm, updateMutation]);

  const handleDeleteClick = useCallback((user: OrgUser) => setDeleteUser(user), []);
  const handleDeleteConfirm = useCallback(() => {
    if (!deleteUser) return;
    deleteMutation.mutate(deleteUser.id, {
      onSuccess: () => setDeleteUser(null),
    });
  }, [deleteUser, deleteMutation]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">Team Members</h1>
          <p className="text-[var(--muted-foreground)] mt-1">Manage users in your organization</p>
        </div>
        <Button onClick={() => setCreateModalOpen(true)}>
          <FiPlus className="w-4 h-4" /> Add User
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            All Users{' '}
            <span className="text-sm font-normal text-[var(--muted-foreground)] ml-2">
              ({users.length})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <FiLoader className="w-8 h-8 animate-spin text-[var(--primary-600)]" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12 text-[var(--muted-foreground)]">
              No team members found. Add one to get started.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Name
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Email
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Role
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Extension
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Phone
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Status
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      WhatsApp
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Privacy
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
                      onEdit={handleEditClick}
                      onDelete={handleDeleteClick}
                      onToggleWa={handleToggleWa}
                      onTogglePrivacy={handleTogglePrivacy}
                      waToggleBusy={toggleWaMutation.isPending}
                      waTogglePending={pendingWaUserId === user.id}
                      privacyToggleBusy={togglePrivacyMutation.isPending}
                      privacyTogglePending={pendingPrivacyUserId === user.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Add Team Member"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleCreateSubmit();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="fullName"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Full Name *
            </label>
            <Input
              id="fullName"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="John Doe"
              required
            />
          </div>
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Email *
            </label>
            <Input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="john@example.com"
              required
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Password *
            </label>
            <Input
              id="password"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Min 8 characters"
              required
            />
          </div>
          <div>
            <label
              htmlFor="role"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Role
            </label>
            <StyledSelect
              id="role"
              value={form.role || 'user'}
              onChange={(v) => setForm({ ...form, role: v as 'user' | 'manager' })}
              className="bg-[var(--card)]"
            >
              <option value="user">User</option>
              <option value="manager">Manager (Admin Access)</option>
            </StyledSelect>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Managers can access the admin panel to monitor calls and manage the team.
            </p>
          </div>
          <div>
            <label
              htmlFor="senderPhone"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Phone Number *
            </label>
            {availableNumbers.length > 0 ? (
              <div className="relative">
                <FiPhone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)] pointer-events-none" />
                <StyledSelect
                  id="senderPhone"
                  value={form.senderPhone || ''}
                  onChange={(v) => setForm({ ...form, senderPhone: v })}
                  className="bg-[var(--card)] pl-10"
                >
                  <option value="">Select a phone number</option>
                  {availableNumbers.map((num) => (
                    <option key={num.id} value={num.phoneNumber}>
                      {num.phoneNumber} ({num.numberType.replace(/_/g, ' ')})
                    </option>
                  ))}
                </StyledSelect>
              </div>
            ) : orgNumbers.length > 0 ? (
              <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                All purchased numbers are already assigned. Purchase more numbers to add team
                members.
              </div>
            ) : (
              <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                No phone numbers available. Purchase numbers first before adding team members.
              </div>
            )}
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              This number will be used as the caller ID for outbound calls.
            </p>
          </div>
          {createMutation.isError && (
            <p className="text-sm text-[var(--danger)]">
              {(createMutation.error as Error)?.message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--border)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateModalOpen(false)}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending || !isFormValid}
              loading={createMutation.isPending}
            >
              Add Member
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal isOpen={editUser !== null} onClose={() => setEditUser(null)} title="Edit Team Member">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleEditSubmit();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="editFullName"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Full Name
            </label>
            <Input
              id="editFullName"
              value={editForm.fullName || ''}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              placeholder="John Doe"
            />
          </div>
          <div>
            <label
              htmlFor="editEmail"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Email
            </label>
            <Input
              id="editEmail"
              type="email"
              value={editForm.email || ''}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              placeholder="john@example.com"
            />
          </div>
          <div>
            <label
              htmlFor="editStatus"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Status
            </label>
            <StyledSelect
              id="editStatus"
              value={editForm.status || 'active'}
              onChange={(v) => setEditForm({ ...editForm, status: v as 'active' | 'inactive' })}
              className="bg-[var(--card)]"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </StyledSelect>
          </div>
          <div>
            <label
              htmlFor="editPassword"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              New Password
            </label>
            <Input
              id="editPassword"
              type="password"
              value={editForm.password || ''}
              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
              placeholder="Leave blank to keep current"
            />
            {editForm.password && editForm.password.length > 0 && editForm.password.length < 8 && (
              <p className="text-xs text-[var(--danger)] mt-1">
                Password must be at least 8 characters
              </p>
            )}
          </div>
          {updateMutation.isError && (
            <p className="text-sm text-[var(--danger)]">
              {(updateMutation.error as Error)?.message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--border)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditUser(null)}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                updateMutation.isPending || (!!editForm.password && editForm.password.length < 8)
              }
              loading={updateMutation.isPending}
            >
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={deleteUser !== null}
        onClose={() => setDeleteUser(null)}
        onConfirm={handleDeleteConfirm}
        title="Remove Team Member"
        message={`Are you sure you want to remove "${deleteUser?.fullName}"? They will lose access to the dialer.`}
        confirmText="Remove"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
