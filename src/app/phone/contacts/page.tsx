'use client';

/**
 * Contacts Page
 *
 * Manage contacts with create, edit, and delete functionality.
 * Features professional pagination with server-side data fetching.
 *
 * @module app/phone/contacts/page
 */

import React, { useState, useCallback, useEffect, memo, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  FiSearch,
  FiPlus,
  FiPhone,
  FiMessageSquare,
  FiEdit2,
  FiTrash2,
  FiUser,
  FiRefreshCw,
  FiX,
  FiAlertTriangle,
  FiStar,
  FiFileText,
  FiShield,
  FiShieldOff,
  FiFilter,
} from 'react-icons/fi';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  Pagination,
  ConfirmModal,
  StyledSelect,
} from '@/components/ui';
import { normalizePhone, isOwnNumber } from '@/lib/utils/phone';
import { ContactForm } from '@/components/forms';
import {
  useContactsPaginated,
  useCreateContact,
  useUpdateContact,
  useDeleteContact,
  usePagination,
  useToggleFavorite,
  useFavoriteContacts,
  useBlockedNumberLookup,
  useBlockContact,
  useUnblockContact,
} from '@/lib/hooks';
import { toast } from '@/lib/stores/toast';
import { useAuthStore } from '@/lib/stores/auth';
import { useContactLookupStore } from '@/lib/stores/contactLookup';
import { PageTransition } from '@/components/phone';
import type { Contact } from '@/lib/api';
import type { CreateContactInput } from '@/lib/validation';

// ============================================================
// Avatar utilities
// ============================================================

const AVATAR_COLORS = [
  '#4f46e5',
  '#7c3aed',
  '#db2777',
  '#dc2626',
  '#ea580c',
  '#d97706',
  '#059669',
  '#0891b2',
  '#2563eb',
  '#6366f1',
];

function getInitials(name: string): string {
  if (!name.trim()) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.trim().substring(0, 2).toUpperCase();
}

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function ContactsPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  // Pagination state
  const pagination = usePagination({ initialPageSize: 20 });

  // Privacy mode — when this agent has wa_phone_mask_enabled, the contacts
  // page hides the raw phone number, locks edit/create (which would surface
  // the number in a form), and disables the Call/SMS shortcuts that would
  // open the dialer with the number prefilled. Read-only by name.
  const isMasked = useAuthStore((state) => !!state.user?.waPhoneMaskEnabled);

  // Search state with debounce
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Type filter state
  const [typeFilter, setTypeFilter] = useState<string>('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Delete confirmation state
  const [contactToDelete, setContactToDelete] = useState<Contact | null>(null);

  // Live region for accessibility announcements
  const [announcement, setAnnouncement] = useState('');
  const announcementTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const announce = useCallback((message: string) => {
    setAnnouncement(message);
    if (announcementTimer.current) clearTimeout(announcementTimer.current);
    announcementTimer.current = setTimeout(() => setAnnouncement(''), 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (announcementTimer.current) clearTimeout(announcementTimer.current);
    };
  }, []);

  // Contact lookup store for duplicate detection
  const contactLookupContacts = useContactLookupStore((s) => s.contacts);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      // Reset to first page when search changes
      pagination.goToPage(1);
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.goToPage is stable from usePagination hook
  }, [searchQuery]);

  // Reset to page 1 when type filter changes
  useEffect(() => {
    pagination.goToPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeFilter]);

  // Fetch contacts with pagination
  const {
    data: contactsData,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useContactsPaginated({
    page: pagination.page,
    limit: pagination.pageSize,
    search: debouncedSearch || undefined,
    type: typeFilter || undefined,
  });

  // Update total items when data changes
  useEffect(() => {
    if (contactsData?.total !== undefined) {
      pagination.setTotalItems(contactsData.total);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pagination.setTotalItems is stable from usePagination hook
  }, [contactsData?.total]);

  // Mutations
  const createContact = useCreateContact();
  const updateContact = useUpdateContact();
  const deleteContact = useDeleteContact();
  const toggleFavorite = useToggleFavorite();

  // Favorite contacts
  const { data: favoriteContacts } = useFavoriteContacts();

  // Blocked contacts
  const { blockedNumberSet, blockedNumberMap } = useBlockedNumberLookup();
  const blockContact = useBlockContact();
  const unblockContact = useUnblockContact();
  const [contactToBlock, setContactToBlock] = useState<Contact | null>(null);

  // Contacts from response
  const contacts = contactsData?.contacts || [];

  // Group contacts by type (favorites first, then by type)
  const favorites = contacts.filter((c) => c.isFavorite);
  const personalContacts = contacts.filter((c) => c.type === 'personal' && !c.isFavorite);
  const businessContacts = contacts.filter((c) => c.type === 'business' && !c.isFavorite);
  const otherContacts = contacts.filter(
    (c) => c.type !== 'personal' && c.type !== 'business' && !c.isFavorite
  );

  // Toggle favorite handler — fire-and-forget, optimistic update handles UI
  const handleToggleFavorite = useCallback(
    (contact: Contact) => {
      toggleFavorite.mutate(
        { id: contact.id, isFavorite: !contact.isFavorite },
        {
          onError: () => toast.error('Failed to update favorite'),
        }
      );
    },
    [toggleFavorite]
  );

  // Handlers with useCallback for memoization
  const handleCreateContact = useCallback(() => {
    setEditingContact(null);
    setApiError(null);
    setIsModalOpen(true);
  }, []);

  const handleEditContact = useCallback((contact: Contact) => {
    setEditingContact(contact);
    setApiError(null);
    setIsModalOpen(true);
  }, []);

  const handleFormSubmit = useCallback(
    async (data: CreateContactInput) => {
      try {
        setApiError(null);
        if (editingContact) {
          // Update is optimistic — close modal immediately, UI already reflects changes
          updateContact.mutate(
            {
              id: editingContact.id,
              data: {
                name: data.name,
                contact: data.contact,
                type: data.type,
                notes: data.notes || undefined,
              },
            },
            {
              onSuccess: () => {
                toast.success('Contact updated');
                announce('Contact updated');
              },
              onError: (err) => {
                toast.error(err instanceof Error ? err.message : 'Failed to update contact');
              },
            }
          );
          setIsModalOpen(false);
        } else {
          // Create waits for server — need server validation (duplicate checks)
          await createContact.mutateAsync({
            name: data.name,
            contact: data.contact,
            type: data.type,
            notes: data.notes || undefined,
          });
          toast.success('Contact created');
          announce('Contact created');
          setIsModalOpen(false);
        }
      } catch (err) {
        console.error('Error saving contact:', err);
        if (err instanceof Error) {
          setApiError(err.message || 'Failed to save contact. Please try again.');
        } else {
          setApiError('Failed to save contact. Please try again.');
        }
      }
    },
    [editingContact, updateContact, createContact, announce]
  );

  const handleDeleteClick = useCallback((contact: Contact) => {
    setContactToDelete(contact);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!contactToDelete) return;
    // Optimistic — close modal immediately, contact already removed from UI
    const id = contactToDelete.id;
    setContactToDelete(null);
    deleteContact.mutate(id, {
      onSuccess: () => {
        toast.success('Contact deleted');
        announce('Contact deleted');
      },
      onError: () => {
        toast.error('Failed to delete contact');
      },
    });
  }, [contactToDelete, deleteContact, announce]);

  const handleCancelDelete = useCallback(() => {
    setContactToDelete(null);
  }, []);

  // Navigate to phone page with dial number pre-filled (SSOT 11-digit format)
  const handleCall = useCallback(
    (contact: Contact) => {
      const normalized = normalizePhone(contact.contact);
      if (isOwnNumber(normalized, user?.senderPhone, user?.phoneNumbers)) {
        toast.error('You cannot call your own number');
        return;
      }
      router.push(`/phone?dial=${encodeURIComponent(normalized)}`);
    },
    [router, user?.senderPhone, user?.phoneNumbers]
  );

  // Navigate to messages page with conversation selected (SSOT 11-digit format)
  const handleSms = useCallback(
    (contact: Contact) => {
      const normalized = normalizePhone(contact.contact);
      router.push(`/phone/messages?phone=${encodeURIComponent(normalized)}`);
    },
    [router]
  );

  const handleBlockToggle = useCallback(
    (contact: Contact) => {
      const normalized = normalizePhone(contact.contact);
      if (blockedNumberSet.has(normalized)) {
        const blockedId = blockedNumberMap.get(normalized);
        if (blockedId) {
          unblockContact.mutate(blockedId, {
            onSuccess: () => {
              toast.success('Number unblocked');
              announce('Number unblocked');
            },
            onError: () => toast.error('Failed to unblock number'),
          });
        }
      } else {
        setContactToBlock(contact);
      }
    },
    [blockedNumberSet, blockedNumberMap, unblockContact, announce]
  );

  const handleConfirmBlock = useCallback(() => {
    if (!contactToBlock) return;
    const normalized = normalizePhone(contactToBlock.contact);
    blockContact.mutate(normalized, {
      onSuccess: () => {
        toast.success('Number blocked');
        announce('Number blocked');
        setContactToBlock(null);
      },
      onError: () => toast.error('Failed to block number'),
    });
  }, [contactToBlock, blockContact, announce]);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setApiError(null);
  }, []);

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  }, []);

  const handleTypeFilterChange = useCallback((value: string) => {
    setTypeFilter(value);
  }, []);

  const handlePageChange = useCallback(
    (page: number) => {
      pagination.goToPage(page);
    },
    [pagination]
  );

  const handlePageSizeChange = useCallback(
    (size: number) => {
      pagination.setPageSize(size);
    },
    [pagination]
  );

  // Only create blocks on server response; edit is optimistic (modal closes immediately)
  const isSaving = createContact.isPending;
  const showLoading = isLoading && contacts.length === 0;
  const showContent = !showLoading && contacts.length > 0;
  const showEmpty = !showLoading && !error && contacts.length === 0;

  return (
    <PageTransition>
      <div className="space-y-6">
        {/* Live Region for Accessibility */}
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[var(--foreground)]">Contacts</h1>
            <p className="text-[var(--muted-foreground)] mt-1">
              Manage your contacts
              {contactsData?.total !== undefined && (
                <span className="ml-2">({contactsData.total.toLocaleString()} total)</span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="icon" onClick={handleRefresh} disabled={isFetching}>
              <FiRefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
            {/* Add Contact requires entering a phone — defeats privacy mode. */}
            {!isMasked && (
              <Button onClick={handleCreateContact}>
                <FiPlus className="w-4 h-4" />
                Add Contact
              </Button>
            )}
          </div>
        </div>

        {/* Search + Type Filter */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-full max-w-md">
            <Input
              placeholder="Search contacts..."
              value={searchQuery}
              onChange={handleSearchChange}
              leftIcon={<FiSearch className="w-4 h-4" />}
            />
          </div>
          <div className="flex items-center gap-2">
            <FiFilter className="w-4 h-4 text-[var(--muted-foreground)]" />
            <StyledSelect
              value={typeFilter}
              onChange={handleTypeFilterChange}
              className="w-auto"
              aria-label="Filter by type"
            >
              <option value="">All Types</option>
              <option value="personal">Personal</option>
              <option value="business">Business</option>
              <option value="other">Other</option>
            </StyledSelect>
          </div>
        </div>

        {/* Error State */}
        {error && contacts.length === 0 && (
          <div className="text-center py-4 text-[var(--danger)]">{error.message}</div>
        )}

        {/* Loading State */}
        {showLoading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-[var(--primary-600)] border-t-transparent" />
          </div>
        )}

        {/* Empty State */}
        {showEmpty && (
          <div className="text-center py-12 text-[var(--muted-foreground)]">
            {searchQuery || typeFilter ? 'No contacts match your search' : 'No contacts found'}
          </div>
        )}

        {/* Contact Lists */}
        {showContent && (
          <>
            {favorites.length > 0 && (
              <ContactSection
                title="Favorites"
                icon={<FiStar className="w-4 h-4 text-yellow-500 fill-yellow-500" />}
                contacts={favorites}
                onEdit={handleEditContact}
                onDelete={handleDeleteClick}
                onCall={handleCall}
                onSms={handleSms}
                onToggleFavorite={handleToggleFavorite}
                onBlockToggle={handleBlockToggle}
                blockedNumberSet={blockedNumberSet}
              />
            )}

            {personalContacts.length > 0 && (
              <ContactSection
                title="Personal"
                contacts={personalContacts}
                onEdit={handleEditContact}
                onDelete={handleDeleteClick}
                onCall={handleCall}
                onSms={handleSms}
                onToggleFavorite={handleToggleFavorite}
                onBlockToggle={handleBlockToggle}
                blockedNumberSet={blockedNumberSet}
              />
            )}

            {businessContacts.length > 0 && (
              <ContactSection
                title="Business"
                contacts={businessContacts}
                onEdit={handleEditContact}
                onDelete={handleDeleteClick}
                onCall={handleCall}
                onSms={handleSms}
                onToggleFavorite={handleToggleFavorite}
                onBlockToggle={handleBlockToggle}
                blockedNumberSet={blockedNumberSet}
              />
            )}

            {otherContacts.length > 0 && (
              <ContactSection
                title="Other"
                contacts={otherContacts}
                onEdit={handleEditContact}
                onDelete={handleDeleteClick}
                onCall={handleCall}
                onSms={handleSms}
                onToggleFavorite={handleToggleFavorite}
                onBlockToggle={handleBlockToggle}
                blockedNumberSet={blockedNumberSet}
              />
            )}

            {/* Pagination */}
            <div className="mt-6 pt-4 border-t border-[var(--border)]">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                hasNextPage={pagination.hasNextPage}
                hasPreviousPage={pagination.hasPreviousPage}
                pageRange={pagination.pageRange}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
                disabled={isFetching}
                showPageSizeSelector={true}
                showTotalItems={true}
              />
            </div>
          </>
        )}

        {/* Contact Modal */}
        {isModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-modal-title"
          >
            <div className="bg-[var(--card)] rounded-xl p-6 w-full max-w-md mx-4 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h2 id="contact-modal-title" className="text-xl font-bold text-[var(--foreground)]">
                  {editingContact ? 'Edit Contact' : 'Add Contact'}
                </h2>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleCloseModal}
                  aria-label="Close"
                >
                  <FiX className="w-5 h-5" />
                </Button>
              </div>

              <ContactForm
                defaultValues={
                  editingContact
                    ? {
                        name: editingContact.name,
                        contact: editingContact.contact,
                        type:
                          (editingContact.type as 'personal' | 'business' | 'other') || 'personal',
                        notes: editingContact.notes || '',
                      }
                    : undefined
                }
                onSubmit={handleFormSubmit}
                onCancel={handleCloseModal}
                isSubmitting={isSaving}
                apiError={apiError}
                submitLabel={editingContact ? 'Update' : 'Create'}
                existingContacts={contactLookupContacts}
                editingContactId={editingContact?.id}
              />
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {contactToDelete && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <div className="bg-[var(--card)] rounded-xl p-6 w-full max-w-sm mx-4 shadow-xl">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                  <FiAlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
                </div>
                <h2
                  id="delete-modal-title"
                  className="text-lg font-semibold text-[var(--foreground)]"
                >
                  Delete Contact
                </h2>
              </div>
              <p className="text-[var(--muted-foreground)] mb-6">
                Are you sure you want to delete{' '}
                <span className="font-medium text-[var(--foreground)]">{contactToDelete.name}</span>
                ? This action cannot be undone.
              </p>
              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={handleCancelDelete}
                  disabled={deleteContact.isPending}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  className="flex-1"
                  onClick={handleConfirmDelete}
                  disabled={deleteContact.isPending}
                >
                  {deleteContact.isPending ? 'Deleting...' : 'Delete'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Block Confirmation Modal */}
        <ConfirmModal
          isOpen={!!contactToBlock}
          title="Block Number"
          message={`Block ${contactToBlock?.name || contactToBlock?.contact || ''}? Calls from this number will be rejected.`}
          confirmText="Block"
          variant="danger"
          loading={blockContact.isPending}
          onConfirm={handleConfirmBlock}
          onClose={() => setContactToBlock(null)}
        />
      </div>
    </PageTransition>
  );
}

// ============================================================
// Sub-components (memoized for performance)
// ============================================================

interface ContactSectionProps {
  title: string;
  icon?: React.ReactNode;
  contacts: Contact[];
  onEdit: (contact: Contact) => void;
  onDelete: (contact: Contact) => void;
  onCall: (contact: Contact) => void;
  onSms: (contact: Contact) => void;
  onToggleFavorite: (contact: Contact) => void;
  onBlockToggle: (contact: Contact) => void;
  blockedNumberSet: Set<string>;
}

const ContactSection = memo(function ContactSection({
  title,
  icon,
  contacts,
  onEdit,
  onDelete,
  onCall,
  onSms,
  onToggleFavorite,
  onBlockToggle,
  blockedNumberSet,
}: ContactSectionProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon}
          {title} ({contacts.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {contacts.map((contact) => (
            <ContactCard
              key={contact.id}
              contact={contact}
              onEdit={onEdit}
              onDelete={onDelete}
              onCall={onCall}
              onSms={onSms}
              onToggleFavorite={onToggleFavorite}
              onBlockToggle={onBlockToggle}
              isBlocked={blockedNumberSet.has(normalizePhone(contact.contact))}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
});

interface ContactCardProps {
  contact: Contact;
  onEdit: (contact: Contact) => void;
  onDelete: (contact: Contact) => void;
  onCall: (contact: Contact) => void;
  onSms: (contact: Contact) => void;
  onToggleFavorite: (contact: Contact) => void;
  onBlockToggle: (contact: Contact) => void;
  isBlocked: boolean;
}

const ContactCard = memo(function ContactCard({
  contact,
  onEdit,
  onDelete,
  onCall,
  onSms,
  onToggleFavorite,
  onBlockToggle,
  isBlocked,
}: ContactCardProps) {
  // Read privacy mode directly from the store rather than threading the
  // flag through ContactSection — keeps section-level prop surface small
  // and the dependency local to the card that actually paints the phone.
  const isMasked = useAuthStore((state) => !!state.user?.waPhoneMaskEnabled);
  const handleEdit = useCallback(() => onEdit(contact), [onEdit, contact]);
  const handleDelete = useCallback(() => onDelete(contact), [onDelete, contact]);
  const handleCall = useCallback(() => onCall(contact), [onCall, contact]);
  const handleSms = useCallback(() => onSms(contact), [onSms, contact]);
  const handleToggleFavorite = useCallback(
    () => onToggleFavorite(contact),
    [onToggleFavorite, contact]
  );
  const handleBlockToggle = useCallback(() => onBlockToggle(contact), [onBlockToggle, contact]);

  const initials = getInitials(contact.name);
  const avatarColor = getAvatarColor(contact.name);

  return (
    <div className="p-4 rounded-xl border border-[var(--border)] hover:border-[var(--primary-300)] hover:shadow-md transition-all">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center"
            style={initials ? { backgroundColor: avatarColor } : undefined}
            aria-hidden="true"
          >
            {initials ? (
              <span className="text-white font-semibold text-sm">{initials}</span>
            ) : (
              <div className="w-12 h-12 rounded-full bg-[var(--primary-100)] dark:bg-[var(--primary-900)] flex items-center justify-center">
                <FiUser className="w-6 h-6 text-[var(--primary-600)]" />
              </div>
            )}
          </div>
          <div>
            <div className="flex items-center gap-1">
              <h3 className="font-semibold text-[var(--foreground)]">{contact.name}</h3>
              <button
                onClick={handleToggleFavorite}
                className="p-1 rounded-full hover:bg-[var(--muted)] transition-colors"
                aria-label={contact.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              >
                <FiStar
                  className={`w-4 h-4 ${
                    contact.isFavorite
                      ? 'text-yellow-500 fill-yellow-500'
                      : 'text-[var(--muted-foreground)]'
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--muted)] text-[var(--muted-foreground)]">
              {contact.type || 'personal'}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-1 text-sm text-[var(--muted-foreground)] mb-4">
        <p>
          {isMasked ? `••••${contact.contact.replace(/\D/g, '').slice(-4) || ''}` : contact.contact}
        </p>
        {contact.notes && (
          <div className="flex items-start gap-1 mt-2 p-2 rounded-lg bg-[var(--muted)]">
            <FiFileText className="w-3 h-3 mt-0.5 flex-shrink-0" aria-hidden="true" />
            <p className="text-xs line-clamp-2">{contact.notes}</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {/*
          Call / SMS / Edit are hidden in privacy mode:
          - Call & SMS open the dialer/composer with the number prefilled
            and visible — that would defeat masking.
          - Edit pops a form whose phone field would expose the raw number.
          Delete + Favorite + Block stay; they don't surface the number.
        */}
        {!isMasked && (
          <>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={handleCall}
              aria-label={`Call ${contact.name}`}
            >
              <FiPhone className="w-3 h-3" aria-hidden="true" />
              Call
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={handleSms}
              aria-label={`Send SMS to ${contact.name}`}
            >
              <FiMessageSquare className="w-3 h-3" aria-hidden="true" />
              SMS
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleEdit}
              aria-label={`Edit ${contact.name}`}
            >
              <FiEdit2 className="w-3 h-3" aria-hidden="true" />
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={handleDelete}
          aria-label={`Delete ${contact.name}`}
        >
          <FiTrash2 className="w-3 h-3 text-[var(--danger)]" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={handleBlockToggle}
          aria-label={isBlocked ? `Unblock ${contact.name}` : `Block ${contact.name}`}
          title={isBlocked ? 'Unblock' : 'Block number'}
        >
          {isBlocked ? (
            <FiShield className="w-3 h-3 text-red-500" aria-hidden="true" />
          ) : (
            <FiShieldOff className="w-3 h-3" aria-hidden="true" />
          )}
        </Button>
      </div>
    </div>
  );
});
