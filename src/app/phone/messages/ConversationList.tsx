'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  FiSearch,
  FiRefreshCw,
  FiTrash2,
  FiX,
  FiPlus,
  FiSquare,
  FiCheckSquare,
  FiUsers,
  FiMessageSquare,
  FiChevronUp,
} from 'react-icons/fi';
import { Card, CardContent, Button, Input } from '@/components/ui';
import { normalizePhone } from '@/lib/utils/phone';
import { useInfiniteScroll } from '@/lib/hooks';
import { useFavoriteNumberLookup, useToggleFavoriteByPhone } from '@/lib/hooks/useContacts';
import {
  UnifiedConversationItem,
  GlobalSearchResultItem,
  type GroupMembershipInfo,
  type SelectedConversation,
  type GroupedMessageResult,
} from './_components';
import type { UnifiedConversation } from '@/lib/api/services/sms.service';

// ============================================================================
// Shared Sub-Components
// ============================================================================

export interface SelectionModeHeaderProps {
  selectedCount: number;
  totalCount: number;
  isDeleting: boolean;
  onSelectAll: () => void;
  onDelete: () => void;
  onCancel: () => void;
}

export function SelectionModeHeader({
  selectedCount,
  totalCount,
  isDeleting,
  onSelectAll,
  onDelete,
  onCancel,
}: SelectionModeHeaderProps) {
  return (
    <div className="flex items-center gap-2 p-2 bg-[var(--muted)] rounded-lg">
      <Button size="sm" variant="ghost" onClick={onSelectAll} className="text-sm">
        {selectedCount === totalCount ? (
          <>
            <FiCheckSquare className="w-4 h-4 mr-1" /> Deselect All
          </>
        ) : (
          <>
            <FiSquare className="w-4 h-4 mr-1" /> Select All
          </>
        )}
      </Button>
      <span className="text-sm text-[var(--muted-foreground)] flex-1">
        {selectedCount} selected
      </span>
      <Button
        size="sm"
        variant="ghost"
        onClick={onDelete}
        disabled={selectedCount === 0 || isDeleting}
        className="text-red-600 hover:text-red-700 hover:bg-red-100 dark:hover:bg-red-900/30"
      >
        {isDeleting ? (
          <div className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
        ) : (
          <FiTrash2 className="w-4 h-4" />
        )}
      </Button>
      <Button size="sm" variant="ghost" onClick={onCancel}>
        <FiX className="w-4 h-4" />
      </Button>
    </div>
  );
}

export function Spinner({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <div
      className={`animate-spin rounded-full border-2 border-[var(--primary-600)] border-t-transparent ${className}`}
    />
  );
}

// ============================================================================
// Types
// ============================================================================

export interface ConversationListProps {
  // Search
  conversationSearch: string;
  setConversationSearch: (value: string) => void;
  debouncedSearch: string;

  // Inbox tab (All / Unread) — server-side filter, spans all pages
  inboxFilter: 'all' | 'unread' | 'favorites';
  setInboxFilter: (filter: 'all' | 'unread' | 'favorites') => void;

  // Conversations data
  conversations: UnifiedConversation[];
  isLoadingConversations: boolean;
  isFetchingConversations: boolean;
  isFetchingMessageSearch: boolean;

  // Infinite scroll
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;

  // Selection
  selectionMode: boolean;
  selectedIds: Set<string>;
  isBulkDeleting: boolean;
  handleSelectAll: () => void;
  handleToggleSelectionMode: () => void;
  handleToggleSelect: (id: string) => void;
  setShowBulkDeleteConfirm: (value: boolean) => void;

  // Conversation selection
  selectedConversation: SelectedConversation | null;
  setSelectedConversation: (conv: SelectedConversation | null) => void;

  // Actions
  handleRefresh: () => void;
  handleOpenNewConversation: () => void;
  setShowCreateGroup: (value: boolean) => void;

  // Message search results
  groupedMessageResults: GroupedMessageResult[];
  isLoadingMessageSearch: boolean;
  handleMessageSearchResultClick: (phoneNumber: string, messageId: number) => void;

  // Group memberships
  groupMemberships: Record<string, GroupMembershipInfo>;

  // Mobile visibility
  showMessagesPanelOnMobile: boolean;
}

// ============================================================================
// Component
// ============================================================================

export function ConversationList({
  conversationSearch,
  setConversationSearch,
  debouncedSearch,
  inboxFilter,
  setInboxFilter,
  conversations,
  isLoadingConversations,
  isFetchingConversations,
  isFetchingMessageSearch,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  selectionMode,
  selectedIds,
  isBulkDeleting,
  handleSelectAll,
  handleToggleSelectionMode,
  handleToggleSelect,
  setShowBulkDeleteConfirm,
  selectedConversation,
  setSelectedConversation,
  handleRefresh,
  handleOpenNewConversation,
  setShowCreateGroup,
  groupedMessageResults,
  isLoadingMessageSearch,
  handleMessageSearchResultClick,
  groupMemberships,
  showMessagesPanelOnMobile,
}: ConversationListProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevFirstConvKeyRef = useRef<string | null>(null);
  const [showNewMessagePill, setShowNewMessagePill] = useState(false);
  const isNearTopRef = useRef(true);

  // Favourite state + toggle for direct chats. Favouriting adds/removes the
  // number as a favourited contact — the same data the Favourites tab reads.
  const favoriteNumbers = useFavoriteNumberLookup();
  const toggleFavorite = useToggleFavoriteByPhone();
  const handleToggleFavorite = useCallback(
    (conv: UnifiedConversation) => {
      if (conv.isGroup || !conv.phoneNumber) return;
      toggleFavorite.mutate({ phone: conv.phoneNumber, name: conv.contactName ?? undefined });
    },
    [toggleFavorite]
  );

  const { sentinelRef } = useInfiniteScroll({
    onLoadMore: () => hasNextPage && fetchNextPage(),
    enabled: hasNextPage && !isFetchingNextPage,
    threshold: 200,
  });

  // Track scroll position to know if user is near the top
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nearTop = el.scrollTop < 100;
    isNearTopRef.current = nearTop;
    if (nearTop) setShowNewMessagePill(false);
  }, []);

  // When first conversation changes: auto-scroll if near top, show pill otherwise
  useEffect(() => {
    if (conversations.length === 0) return;
    const first = conversations[0];
    const key = `${first.isGroup ? `g${first.groupId}` : first.phoneNumber}-${first.lastMessageAt}`;
    if (prevFirstConvKeyRef.current !== null && prevFirstConvKeyRef.current !== key) {
      if (isNearTopRef.current) {
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setShowNewMessagePill(true);
      }
    }
    prevFirstConvKeyRef.current = key;
  }, [conversations]);

  const handleNewMessagePillClick = useCallback(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setShowNewMessagePill(false);
  }, []);

  const getConversationId = (conv: UnifiedConversation) => {
    return conv.isGroup ? `group-${conv.groupId}` : normalizePhone(conv.phoneNumber || '');
  };

  const isConversationSelected = (conv: UnifiedConversation) => {
    if (!selectedConversation) return false;
    if (conv.isGroup && selectedConversation.type === 'group') {
      return conv.groupId === selectedConversation.groupId;
    }
    if (!conv.isGroup && selectedConversation.type === 'direct' && conv.phoneNumber) {
      return normalizePhone(conv.phoneNumber) === selectedConversation.id;
    }
    return false;
  };

  const handleConversationClick = (conv: UnifiedConversation) => {
    if (conv.isGroup === true && conv.groupId !== undefined && conv.groupId !== null) {
      setSelectedConversation({
        type: 'group',
        id: `group-${conv.groupId}`,
        groupId: conv.groupId,
      });
    } else if (conv.phoneNumber) {
      setSelectedConversation({
        type: 'direct',
        id: normalizePhone(conv.phoneNumber),
        phoneNumber: conv.phoneNumber,
      });
    } else if (conv.id) {
      setSelectedConversation({
        type: 'direct',
        id: normalizePhone(conv.id),
        phoneNumber: conv.id,
      });
    }
  };

  return (
    <Card
      className={`lg:col-span-1 flex flex-col h-full overflow-hidden ${showMessagesPanelOnMobile ? 'hidden lg:flex' : 'flex'}`}
    >
      <CardContent className="p-4 flex flex-col h-full min-h-0">
        {selectionMode ? (
          <div className="mb-4">
            <SelectionModeHeader
              selectedCount={selectedIds.size}
              totalCount={conversations.length}
              isDeleting={isBulkDeleting}
              onSelectAll={handleSelectAll}
              onDelete={() => setShowBulkDeleteConfirm(true)}
              onCancel={handleToggleSelectionMode}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-2 mb-4">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Input
                  placeholder="Search conversations & messages..."
                  value={conversationSearch}
                  onChange={(e) => setConversationSearch(e.target.value)}
                  leftIcon={<FiSearch className="w-4 h-4" aria-hidden="true" />}
                  aria-label="Search conversations and messages"
                />
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={handleRefresh}
                disabled={isFetchingConversations || isFetchingMessageSearch}
                aria-label="Refresh"
              >
                <FiRefreshCw
                  className={`w-4 h-4 ${
                    isFetchingConversations || isFetchingMessageSearch ? 'animate-spin' : ''
                  }`}
                />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                onClick={handleToggleSelectionMode}
                aria-label="Select conversations"
                title="Select to delete"
              >
                <FiCheckSquare className="w-4 h-4" />
              </Button>
            </div>
            {/* Inbox tabs: All / Unread / Favourites (all server-side filters).
                'Unread' keeps live replies findable while campaign sends flood
                the list; 'Favourites' shows chats with favourited contacts. */}
            <div
              className="flex gap-1 p-0.5 rounded-lg bg-[var(--muted)]"
              role="tablist"
              aria-label="Inbox filter"
            >
              {(['all', 'unread', 'favorites'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={inboxFilter === tab}
                  onClick={() => setInboxFilter(tab)}
                  className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    inboxFilter === tab
                      ? 'bg-[var(--background)] text-[var(--foreground)] shadow-sm'
                      : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'unread' ? 'Unread' : 'Favourites'}
                </button>
              ))}
            </div>
            {/* New conversation / New group buttons */}
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                className="flex-1 justify-start"
                onClick={handleOpenNewConversation}
              >
                <FiMessageSquare className="w-4 h-4 mr-2" />
                New Message
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="flex-1 justify-start"
                onClick={() => setShowCreateGroup(true)}
              >
                <FiUsers className="w-4 h-4 mr-2" />
                New Group
              </Button>
            </div>
          </div>
        )}

        {isLoadingConversations && conversations.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <Spinner />
          </div>
        ) : conversations.length === 0 && groupedMessageResults.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-[var(--muted-foreground)] gap-4 px-6 text-center">
            <FiMessageSquare className="w-12 h-12 opacity-30" />
            {conversationSearch ? (
              <p className="text-sm">No results for &quot;{conversationSearch}&quot;</p>
            ) : inboxFilter === 'favorites' ? (
              <div>
                <p className="font-medium text-[var(--foreground)]">No favourite chats</p>
                <p className="text-sm mt-1">Star a contact and their chats will show up here.</p>
              </div>
            ) : inboxFilter === 'unread' ? (
              <div>
                <p className="font-medium text-[var(--foreground)]">You&apos;re all caught up</p>
                <p className="text-sm mt-1">No unread messages.</p>
              </div>
            ) : (
              <>
                <div>
                  <p className="font-medium text-[var(--foreground)]">No conversations yet</p>
                  <p className="text-sm mt-1">Send a message or create a group to get started</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleOpenNewConversation}>
                    <FiPlus className="w-4 h-4 mr-1" />
                    New Message
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setShowCreateGroup(true)}>
                    <FiUsers className="w-4 h-4 mr-1" />
                    New Group
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex-1 relative min-h-0">
            {/* New message pill */}
            {showNewMessagePill && (
              <button
                onClick={handleNewMessagePillClick}
                className="absolute top-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-3 py-1.5 bg-[var(--primary-600)] text-white text-xs font-medium rounded-full shadow-lg hover:bg-[var(--primary-700)] transition-all animate-in slide-in-from-top-2 duration-200"
              >
                <FiChevronUp className="w-3 h-3" />
                New message
              </button>
            )}
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="h-full overflow-y-auto space-y-1"
              role="listbox"
              aria-label="Conversations"
            >
              {conversations.map((conv) => {
                const convId = getConversationId(conv);
                const isSelected = isConversationSelected(conv);
                const isChecked = selectedIds.has(convId);
                const groupInfo =
                  !conv.isGroup && conv.phoneNumber
                    ? groupMemberships[normalizePhone(conv.phoneNumber)]
                    : undefined;
                return (
                  <UnifiedConversationItem
                    key={convId}
                    conversation={conv}
                    isSelected={isSelected}
                    isSelectionMode={selectionMode}
                    isChecked={isChecked}
                    onClick={() => handleConversationClick(conv)}
                    onToggleSelect={() => handleToggleSelect(convId)}
                    groupMembership={groupInfo}
                    isFavorite={
                      !conv.isGroup && conv.phoneNumber
                        ? favoriteNumbers.has(normalizePhone(conv.phoneNumber))
                        : false
                    }
                    onToggleFavorite={() => handleToggleFavorite(conv)}
                  />
                );
              })}

              {/* Infinite scroll sentinel */}
              <div ref={sentinelRef} className="h-1" />
              {isFetchingNextPage && (
                <div className="flex items-center justify-center py-3">
                  <Spinner className="w-5 h-5" />
                </div>
              )}

              {debouncedSearch.length >= 2 && groupedMessageResults.length > 0 && (
                <>
                  <div className="px-3 py-2 mt-2 border-t border-[var(--border)]">
                    <p className="text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wider">
                      Messages containing &quot;{debouncedSearch}&quot;
                    </p>
                  </div>
                  {groupedMessageResults.map((group) => (
                    <GlobalSearchResultItem
                      key={group.phone}
                      phone={group.phone}
                      messages={group.messages}
                      searchQuery={debouncedSearch}
                      onMessageClick={(messageId) =>
                        handleMessageSearchResultClick(group.phone, messageId)
                      }
                    />
                  ))}
                </>
              )}

              {debouncedSearch.length >= 2 && isLoadingMessageSearch && (
                <div className="flex items-center justify-center py-4">
                  <Spinner className="w-5 h-5" />
                  <span className="ml-2 text-sm text-[var(--muted-foreground)]">
                    Searching messages...
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
