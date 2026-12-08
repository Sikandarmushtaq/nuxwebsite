'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { FiX, FiPlus, FiUsers, FiTrash2, FiUser } from 'react-icons/fi';
import { Button, Input } from '@/components/ui';
import { useCreateGroup } from '@/lib/hooks';
import { useToast } from '@/lib/stores/toast';
import { formatPhoneNumber } from '@/lib/utils/phone';
import { ContactPicker, type SelectedMember } from './ContactPicker';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGroupCreated?: (groupId: number) => void;
}

/**
 * Modal for creating a new SMS group
 *
 * Features:
 * - Group name and optional description
 * - Smart contact picker for adding members
 * - Member management with remove functionality
 * - Form validation
 */
export const CreateGroupModal = React.memo(function CreateGroupModal({
  isOpen,
  onClose,
  onGroupCreated,
}: CreateGroupModalProps) {
  const toast = useToast();
  const createGroup = useCreateGroup();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [members, setMembers] = useState<SelectedMember[]>([]);
  const [showContactPicker, setShowContactPicker] = useState(false);

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setGroupName('');
      setDescription('');
      setMembers([]);
      setShowContactPicker(false);
      requestAnimationFrame(() => nameInputRef.current?.focus());
    }
  }, [isOpen]);

  // Handle escape key (only when picker is closed)
  useEffect(() => {
    if (!isOpen || showContactPicker) return;

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose, showContactPicker]);

  const handleAddMember = useCallback(
    (member: Omit<SelectedMember, 'id'>) => {
      const newMember: SelectedMember = {
        id: `${Date.now()}-${member.phoneNumber}`,
        ...member,
      };

      setMembers((prev) => [...prev, newMember]);
      toast.success(`Added ${member.name || formatPhoneNumber(member.phoneNumber)}`);
    },
    [toast]
  );

  const handleRemoveMember = useCallback((id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleSubmit = useCallback(async () => {
    const trimmedName = groupName.trim();

    if (!trimmedName) {
      toast.error('Please enter a group name');
      return;
    }

    if (members.length === 0) {
      toast.error('Please add at least one member');
      return;
    }

    try {
      const result = await createGroup.mutateAsync({
        name: trimmedName,
        description: description.trim() || undefined,
        members: members.map((m) => m.phoneNumber),
      });

      toast.success(`Group "${trimmedName}" created with ${members.length} member(s)`);
      onGroupCreated?.(result.id);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create group');
    }
  }, [groupName, description, members, createGroup, toast, onGroupCreated, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-group-title"
      >
        <div className="bg-[var(--card)] rounded-xl shadow-xl w-full max-w-md mx-4 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              <FiUsers className="w-5 h-5 text-[var(--primary-600)]" />
              <h2 id="create-group-title" className="text-lg font-semibold">
                Create Group
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-[var(--muted)] transition-colors"
              aria-label="Close"
            >
              <FiX className="w-5 h-5" />
            </button>
          </div>

          {/* Content */}
          <div className="p-4 space-y-4 max-h-[60vh] overflow-y-auto">
            {/* Group Name */}
            <div>
              <label htmlFor="group-name" className="block text-sm font-medium mb-1.5">
                Group Name <span className="text-red-500">*</span>
              </label>
              <Input
                id="group-name"
                ref={nameInputRef}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Enter group name"
                maxLength={100}
              />
            </div>

            {/* Description */}
            <div>
              <label htmlFor="group-description" className="block text-sm font-medium mb-1.5">
                Description
              </label>
              <textarea
                id="group-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description"
                maxLength={500}
                rows={2}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--input)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-500)] resize-none"
              />
            </div>

            {/* Members Section */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium">
                  Members <span className="text-red-500">*</span>
                  {members.length > 0 && (
                    <span className="text-[var(--muted-foreground)] font-normal ml-1">
                      ({members.length})
                    </span>
                  )}
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowContactPicker(true)}
                  className="text-[var(--primary-600)] hover:text-[var(--primary-700)]"
                >
                  <FiPlus className="w-4 h-4 mr-1" />
                  Add
                </Button>
              </div>

              {/* Members List */}
              {members.length > 0 ? (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {members.map((member) => (
                    <MemberItem key={member.id} member={member} onRemove={handleRemoveMember} />
                  ))}
                </div>
              ) : (
                <EmptyMembersState />
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 p-4 border-t border-[var(--border)]">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={createGroup.isPending || !groupName.trim() || members.length === 0}
            >
              {createGroup.isPending ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Creating...
                </div>
              ) : (
                'Create Group'
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Contact Picker (separate layer) */}
      <ContactPicker
        isOpen={showContactPicker}
        onClose={() => setShowContactPicker(false)}
        onAddMember={handleAddMember}
        existingMembers={members}
      />
    </>
  );
});

/**
 * Individual member item component
 */
const MemberItem = React.memo(function MemberItem({
  member,
  onRemove,
}: {
  member: SelectedMember;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="flex items-center justify-between p-2.5 rounded-lg bg-[var(--muted)]">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-8 h-8 rounded-full bg-[var(--primary-100)] dark:bg-[var(--primary-900)] flex items-center justify-center flex-shrink-0">
          <FiUser className="w-4 h-4 text-[var(--primary-600)]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-sm truncate">
            {member.name || formatPhoneNumber(member.phoneNumber)}
          </p>
          {member.name && (
            <p className="text-xs text-[var(--muted-foreground)]">
              {formatPhoneNumber(member.phoneNumber)}
            </p>
          )}
        </div>
      </div>
      <button
        onClick={() => onRemove(member.id)}
        className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 transition-colors"
        aria-label={`Remove ${member.name || member.phoneNumber}`}
      >
        <FiTrash2 className="w-4 h-4" />
      </button>
    </div>
  );
});

/**
 * Empty state for members list
 */
const EmptyMembersState = React.memo(function EmptyMembersState() {
  return (
    <div className="text-center py-6 text-[var(--muted-foreground)] bg-[var(--muted)] rounded-lg">
      <FiUsers className="w-8 h-8 mx-auto mb-2 opacity-50" />
      <p className="text-sm">No members added yet</p>
      <p className="text-xs mt-1">Click "Add" to select contacts or enter numbers</p>
    </div>
  );
});

export default CreateGroupModal;
