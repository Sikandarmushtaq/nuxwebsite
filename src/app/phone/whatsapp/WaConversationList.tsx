'use client';

import React, { useRef, useCallback, useEffect } from 'react';
import { FaWhatsapp } from 'react-icons/fa';
import { FiSearch, FiRefreshCw, FiPlus, FiCheckSquare, FiMessageSquare } from 'react-icons/fi';
import { Card, CardContent, Button, Input } from '@/components/ui';
import { normalizePhone } from '@/lib/utils/phone';
import { useAuthStore } from '@/lib/stores';
import { useMyCustomers, useWaTypingIndicators } from '@/lib/hooks';
import { WaConversationItem, SelectionModeHeader, Spinner } from './_components';
import type { WaConversation } from '@/lib/api/services/whatsapp-types';

// ============================================================================
// Types
// ============================================================================

export interface WaConversationListProps {
  // Search
  conversationSearch: string;
  setConversationSearch: (value: string) => void;

  // Conversations data
  conversations: WaConversation[];
  isLoadingConversations: boolean;
  isFetchingConversations: boolean;

  // Selection
  selectionMode: boolean;
  selectedConversations: Set<string>;
  isBulkDeleting: boolean;
  handleSelectAll: () => void;
  handleToggleSelectionMode: () => void;
  handleToggleSelect: (phone: string) => void;
  setShowBulkDeleteConfirm: (value: boolean) => void;

  // Conversation selection
  selectedPhone: string | null;
  setSelectedPhone: (phone: string | null) => void;

  // Actions
  handleRefresh: () => void;
  handleOpenNewConversation: () => void;

  // Window map
  windowMap: Map<string, string>;

  // Unread count
  unreadCount: number;

  // Infinite scroll
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;

  // Mobile visibility
  showMessagesPanelOnMobile: boolean;
}

// ============================================================================
// Component
// ============================================================================

export function WaConversationList({
  conversationSearch,
  setConversationSearch,
  conversations,
  isLoadingConversations,
  isFetchingConversations,
  selectionMode,
  selectedConversations,
  isBulkDeleting,
  handleSelectAll,
  handleToggleSelectionMode,
  handleToggleSelect,
  setShowBulkDeleteConfirm,
  selectedPhone,
  setSelectedPhone,
  handleRefresh,
  handleOpenNewConversation,
  windowMap,
  unreadCount,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  showMessagesPanelOnMobile,
}: WaConversationListProps) {
  // Privacy mode: masked agents can't initiate (typing a number defeats the
  // mask). They can only respond to inbound conversations.
  // Truthy check — TINYINT(1) comes back as number 1, not boolean true.
  const isMasked = useAuthStore((state) => !!state.user?.waPhoneMaskEnabled);
  // Has the agent been assigned customers? Used to refine the empty-state
  // copy — when assignments exist, "no conversations" is technically true
  // but the merged list already shows the customers as entry points, so
  // the empty state changes from a CTA to a soft hint. React Query dedupes
  // this with the conversation-state hook's call.
  const { data: myCustomers } = useMyCustomers();
  const hasAssignedCustomers = (myCustomers?.length ?? 0) > 0;

  // Manager-side typing pulse. The hook itself short-circuits for
  // non-managers and for orgs without the feature flag, so wiring it
  // here is free for users who shouldn't see indicators.
  const { getTyper } = useWaTypingIndicators();
  // Infinite scroll sentinel observer
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const setupObserver = useCallback(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
    }
    if (!sentinelRef.current || !hasNextPage || isFetchingNextPage) return;

    observerRef.current = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          fetchNextPage();
        }
      },
      { rootMargin: '200px' }
    );
    observerRef.current.observe(sentinelRef.current);
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    setupObserver();
    return () => {
      observerRef.current?.disconnect();
    };
  }, [setupObserver]);
  return (
    <Card
      className={`lg:col-span-1 flex flex-col h-full overflow-hidden ${showMessagesPanelOnMobile ? 'hidden lg:flex' : 'flex'}`}
    >
      <CardContent className="p-4 flex flex-col h-full min-h-0">
        {selectionMode ? (
          <div className="mb-4">
            <SelectionModeHeader
              selectedCount={selectedConversations.size}
              totalCount={conversations.length}
              isDeleting={isBulkDeleting}
              onSelectAll={handleSelectAll}
              onDelete={() => setShowBulkDeleteConfirm(true)}
              onCancel={handleToggleSelectionMode}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-2 mb-4">
            {/* Header */}
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <FaWhatsapp className="text-green-500" />
                WhatsApp
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-xs bg-green-500 text-white rounded-full">
                    {unreadCount}
                  </span>
                )}
              </h2>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={handleRefresh}
                  disabled={isFetchingConversations}
                  aria-label="Refresh"
                >
                  <FiRefreshCw
                    className={`w-4 h-4 ${isFetchingConversations ? 'animate-spin' : ''}`}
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
            </div>

            {/* Search */}
            <Input
              placeholder="Search conversations..."
              value={conversationSearch}
              onChange={(e) => setConversationSearch(e.target.value)}
              leftIcon={<FiSearch className="w-4 h-4" aria-hidden="true" />}
              aria-label="Search WhatsApp conversations"
            />

            {/*
              New conversation button — hidden in privacy mode. The new-chat
              flow asks for a phone number, which is exactly the data masking
              is meant to protect; allowing it would defeat the feature.
            */}
            {!isMasked && (
              <Button
                size="sm"
                variant="ghost"
                className="justify-start"
                onClick={handleOpenNewConversation}
              >
                <FiMessageSquare className="w-4 h-4 mr-2 text-green-500" />
                New Chat
              </Button>
            )}
          </div>
        )}

        {isLoadingConversations && conversations.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <Spinner />
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-[var(--muted-foreground)] gap-4 px-6 text-center">
            <FaWhatsapp className="w-12 h-12 opacity-20 text-green-500" />
            {conversationSearch ? (
              <p className="text-sm">No results for &quot;{conversationSearch}&quot;</p>
            ) : hasAssignedCustomers ? (
              // The agent already has customers visible in the My Customers
              // panel above — pointing at them is more useful than a generic
              // "no conversations" message. Skip the New Chat CTA entirely
              // when customers exist, regardless of mask state.
              <p className="text-sm">
                Pick a customer from the list above to start a conversation.
              </p>
            ) : (
              <>
                <div>
                  <p className="font-medium text-[var(--foreground)]">No conversations yet</p>
                  <p className="text-sm mt-1">
                    {isMasked
                      ? 'Inbound WhatsApp messages will appear here'
                      : 'Start a new WhatsApp chat by sending a template message'}
                  </p>
                </div>
                {!isMasked && (
                  <Button size="sm" onClick={handleOpenNewConversation}>
                    <FiPlus className="w-4 h-4 mr-1" />
                    New Chat
                  </Button>
                )}
              </>
            )}
          </div>
        ) : (
          <div
            className="flex-1 overflow-y-auto space-y-1 min-h-0"
            role="listbox"
            aria-label="WhatsApp Conversations"
          >
            {conversations.map((conv) => {
              const normalized = normalizePhone(conv.phoneNumber);
              const isSelected = !!selectedPhone && normalizePhone(selectedPhone) === normalized;
              const isChecked = selectedConversations.has(normalized);
              const windowEnd = windowMap.get(normalized);
              // Typing indicator is keyed by normalized customer phone
              // (matches what the server emits). getTyper returns null
              // for non-managers and for orgs without the feature, so
              // the badge stays invisible until both conditions hold.
              const typer = getTyper(normalized);

              return (
                <WaConversationItem
                  key={normalized}
                  conversation={conv}
                  isSelected={isSelected}
                  isSelectionMode={selectionMode}
                  isChecked={isChecked}
                  onClick={() => setSelectedPhone(conv.phoneNumber)}
                  onToggleSelect={() => handleToggleSelect(conv.phoneNumber)}
                  windowEnd={windowEnd}
                  typingAgentName={typer?.userName ?? null}
                />
              );
            })}
            {/* Infinite scroll sentinel */}
            {hasNextPage && (
              <div ref={sentinelRef} className="flex justify-center py-2">
                {isFetchingNextPage && <Spinner className="w-4 h-4" />}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
