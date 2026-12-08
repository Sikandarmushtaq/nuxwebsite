'use client';

import React, { useCallback } from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { FiSquare, FiCheckSquare } from 'react-icons/fi';
import { useContactDisplayName } from '@/lib/hooks';
import { formatConversationTime } from '@/lib/utils/datetime';
import { CountdownTimer } from './CountdownTimer';
import { MessageTypeIcon } from './MessageTypeIcon';
import type { WaConversation } from '@/lib/api/services/whatsapp-types';

// ============================================================================
// Types
// ============================================================================

interface WaConversationItemProps {
  conversation: WaConversation;
  isSelected: boolean;
  isSelectionMode: boolean;
  isChecked: boolean;
  onClick: () => void;
  onToggleSelect: () => void;
  /** Window end timestamp (if 24h window is active) */
  windowEnd?: string;
  /**
   * When non-null, render the typing pulse instead of the last-message
   * preview — "X is typing…". Sourced upstream from `useWaTypingIndicators`,
   * so only managers (and admins) get a non-null value here.
   */
  typingAgentName?: string | null;
}

// ============================================================================
// Component
// ============================================================================

/**
 * WhatsApp conversation list item.
 * Displays contact name, last message preview, message type icon,
 * unread badge, countdown timer, and timestamp.
 * Memoized for performance.
 */
export const WaConversationItem = React.memo(function WaConversationItem({
  conversation,
  isSelected,
  isSelectionMode,
  isChecked,
  onClick,
  onToggleSelect,
  windowEnd,
  typingAgentName,
}: WaConversationItemProps) {
  const contactDisplayName = useContactDisplayName(
    conversation.phoneNumber,
    conversation.contactName
  );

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
      aria-label={`WhatsApp conversation with ${contactDisplayName}${conversation.unreadCount > 0 ? `, ${conversation.unreadCount} unread` : ''}`}
      className={`w-full p-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-green-500 ${
        isSelected && !isSelectionMode
          ? 'bg-green-600 text-white'
          : isChecked
            ? 'bg-green-100 dark:bg-green-900/50'
            : 'hover:bg-[var(--muted)]'
      }`}
    >
      <div className="flex items-start gap-3">
        {isSelectionMode && (
          <div className="flex-shrink-0 pt-0.5">
            {isChecked ? (
              <FiCheckSquare className="w-5 h-5 text-green-500" />
            ) : (
              <FiSquare className="w-5 h-5 text-[var(--muted-foreground)]" />
            )}
          </div>
        )}

        {/* Avatar */}
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-green-500/20 flex items-center justify-center">
          <FaWhatsapp className="w-5 h-5 text-green-500" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <p
              className={`font-medium truncate ${isSelected && !isSelectionMode ? 'text-white' : 'text-[var(--foreground)]'}`}
            >
              {contactDisplayName}
            </p>
            <span
              className={`text-xs ml-2 whitespace-nowrap ${isSelected && !isSelectionMode ? 'text-white/80' : 'text-[var(--muted-foreground)]'}`}
            >
              {conversation.lastMessageTime
                ? formatConversationTime(conversation.lastMessageTime)
                : ''}
            </span>
          </div>

          <div className="flex items-center justify-between mt-0.5">
            <p
              className={`text-sm truncate flex items-center gap-1 ${isSelected && !isSelectionMode ? 'text-white/70' : 'text-[var(--muted-foreground)]'} ${
                !conversation.lastMessage && conversation.lastMessageType === 'text'
                  ? 'italic opacity-70'
                  : ''
              }`}
            >
              {/*
                Preview states (priority order):
                  - Agent currently typing (manager-only signal): pulse +
                    "X is typing…". Overrides last-message so the most
                    actionable signal wins.
                  - Real text body → show as-is.
                  - Non-text last message (image / audio / etc) → "[type]".
                  - Synthetic entry from an assigned customer with no
                    messages yet → softer "No messages yet" italic.
              */}
              {typingAgentName ? (
                <span
                  className={`flex items-center gap-1.5 italic ${
                    isSelected && !isSelectionMode ? 'text-white' : 'text-green-500'
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
                  </span>
                  {typingAgentName} is typing…
                </span>
              ) : conversation.lastMessage ? (
                <>
                  <MessageTypeIcon type={conversation.lastMessageType} />
                  {conversation.lastMessage}
                </>
              ) : conversation.lastMessageType !== 'text' ? (
                <>
                  <MessageTypeIcon type={conversation.lastMessageType} />
                  {`[${conversation.lastMessageType}]`}
                </>
              ) : (
                'No messages yet'
              )}
            </p>
            <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
              {windowEnd && <CountdownTimer windowEnd={windowEnd} />}
              {!isSelectionMode && conversation.unreadCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-green-500 text-white">
                  {conversation.unreadCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </button>
  );
});
