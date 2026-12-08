'use client';

import React, { useCallback } from 'react';
import { FiSquare, FiCheckSquare, FiUsers, FiUser, FiStar } from 'react-icons/fi';
import { useContactDisplayName } from '@/lib/hooks';
import { formatConversationTime } from '@/lib/utils/datetime';
import { getConversationPreview } from './utils';
import type { UnifiedConversation } from '@/lib/api';

/**
 * Group membership info for a direct conversation
 * Shown as a subtle badge — both 1-1 and group chat work simultaneously
 */
export interface GroupMembershipInfo {
  groupId: number;
  groupName: string;
  groupUuid: string;
}

interface UnifiedConversationItemProps {
  conversation: UnifiedConversation;
  isSelected: boolean;
  isSelectionMode: boolean;
  isChecked: boolean;
  onClick: () => void;
  onToggleSelect: () => void;
  /** If this contact is also in a group (shown as subtle badge) */
  groupMembership?: GroupMembershipInfo;
  /** Whether this chat's number is a favourited contact (direct chats only). */
  isFavorite?: boolean;
  /** Toggle this chat's favourite state. */
  onToggleFavorite?: () => void;
}

/**
 * Unified conversation list item - supports both direct and group conversations
 * Memoized for performance
 */
export const UnifiedConversationItem = React.memo(function UnifiedConversationItem({
  conversation,
  isSelected,
  isSelectionMode,
  isChecked,
  onClick,
  onToggleSelect,
  groupMembership,
  isFavorite = false,
  onToggleFavorite,
}: UnifiedConversationItemProps) {
  // For direct conversations, use contact lookup
  // For groups, use the group name directly
  const contactDisplayName = useContactDisplayName(
    conversation.phoneNumber || '',
    conversation.contactName
  );

  const displayName = conversation.isGroup ? conversation.displayName : contactDisplayName;

  const handleClick = useCallback(() => {
    if (isSelectionMode) {
      onToggleSelect();
    } else {
      onClick();
    }
  }, [isSelectionMode, onClick, onToggleSelect]);

  return (
    <button
      onClick={handleClick}
      role="option"
      aria-selected={isSelected}
      aria-label={`${conversation.isGroup ? 'Group' : 'Conversation with'} ${displayName}${groupMembership ? ` (also in group ${groupMembership.groupName})` : ''}${conversation.unreadCount > 0 ? `, ${conversation.unreadCount} unread` : ''}`}
      className={`w-full p-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-600)] ${
        isSelected && !isSelectionMode
          ? 'bg-[var(--primary-600)] text-white'
          : isChecked
            ? 'bg-[var(--primary-100)] dark:bg-[var(--primary-900)]/50'
            : 'hover:bg-[var(--muted)]'
      }`}
    >
      <div className="flex items-start gap-3">
        {isSelectionMode && (
          <div className="flex-shrink-0 pt-0.5">
            {isChecked ? (
              <FiCheckSquare className="w-5 h-5 text-[var(--primary-600)]" />
            ) : (
              <FiSquare className="w-5 h-5 text-[var(--muted-foreground)]" />
            )}
          </div>
        )}

        {/* Avatar/Icon */}
        <div
          className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${
            conversation.isGroup
              ? 'bg-[var(--primary-100)] dark:bg-[var(--primary-900)] text-[var(--primary-600)]'
              : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
          }`}
        >
          {conversation.isGroup ? <FiUsers className="w-5 h-5" /> : <FiUser className="w-5 h-5" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 min-w-0">
              <p
                className={`font-medium truncate ${isSelected && !isSelectionMode ? 'text-white' : 'text-[var(--foreground)]'}`}
              >
                {displayName}
              </p>
              {conversation.isGroup && conversation.memberCount !== undefined && (
                <span
                  className={`text-xs whitespace-nowrap ${isSelected && !isSelectionMode ? 'text-white/80' : 'text-[var(--muted-foreground)]'}`}
                >
                  ({conversation.memberCount})
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 ml-2 flex-shrink-0">
              {/* Favourite toggle — direct chats only (groups have no contact).
                  Nested role=button (not <button>) to stay valid inside the row
                  button; stopPropagation so it never opens/selects the chat. */}
              {!conversation.isGroup && !isSelectionMode && onToggleFavorite && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
                  aria-pressed={isFavorite}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleFavorite();
                    }
                  }}
                  className={`p-0.5 rounded transition-colors cursor-pointer ${
                    isSelected && !isSelectionMode
                      ? isFavorite
                        ? 'text-amber-300'
                        : 'text-white/60 hover:text-white'
                      : isFavorite
                        ? 'text-amber-500'
                        : 'text-[var(--muted-foreground)]/50 hover:text-amber-500'
                  }`}
                >
                  <FiStar className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                </span>
              )}
              <span
                className={`text-xs whitespace-nowrap ${isSelected && !isSelectionMode ? 'text-white/80' : 'text-[var(--muted-foreground)]'}`}
              >
                {conversation.lastMessageAt
                  ? formatConversationTime(conversation.lastMessageAt)
                  : ''}
              </span>
            </div>
          </div>

          {/* Subtle badge when contact is also in a group */}
          {!conversation.isGroup && groupMembership && (
            <p
              className={`text-xs flex items-center gap-1 mt-0.5 ${isSelected && !isSelectionMode ? 'text-white/60' : 'text-[var(--muted-foreground)]'}`}
            >
              <FiUsers className="w-3 h-3" />
              {groupMembership.groupName}
            </p>
          )}

          <p
            className={`text-sm truncate mt-1 ${isSelected && !isSelectionMode ? 'text-white/70' : 'text-[var(--muted-foreground)]'}`}
          >
            {getConversationPreview(conversation.lastMessage, conversation.lastMessageMediaUrl)}
          </p>
        </div>

        {!isSelectionMode && conversation.unreadCount > 0 && (
          <span className="ml-2 px-2 py-0.5 text-xs font-semibold rounded-full bg-[var(--primary-600)] text-white">
            {conversation.unreadCount}
          </span>
        )}
      </div>
    </button>
  );
});

export default UnifiedConversationItem;
