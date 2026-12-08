'use client';

import React from 'react';
import { useContactDisplayName } from '@/lib/hooks';
import { formatPhoneNumber } from '@/lib/utils/formatting';

interface ConversationHeaderContentProps {
  phone: string;
  contactName?: string | null;
  isNewConversation: boolean;
}

/**
 * Conversation header with SSOT contact resolution
 */
export const ConversationHeaderContent = React.memo(function ConversationHeaderContent({
  phone,
  contactName,
  isNewConversation,
}: ConversationHeaderContentProps) {
  // SSOT: Use contact lookup store for name resolution
  const displayName = useContactDisplayName(phone, contactName);
  const hasContactName = displayName !== formatPhoneNumber(phone);

  return (
    <div>
      <h3 className="font-semibold">{displayName}</h3>
      {hasContactName && (
        <p className="text-sm text-[var(--muted-foreground)]">{formatPhoneNumber(phone)}</p>
      )}
      {isNewConversation && <p className="text-sm text-[var(--primary-600)]">New conversation</p>}
    </div>
  );
});

export default ConversationHeaderContent;
