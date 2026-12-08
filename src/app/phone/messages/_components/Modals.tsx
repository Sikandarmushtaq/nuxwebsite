'use client';

import React, { useCallback } from 'react';
import { FiSend, FiX, FiTrash2, FiDownload } from 'react-icons/fi';
import { Button, Input } from '@/components/ui';
import { downloadImage } from './utils';

// ============================================================
// NEW CONVERSATION MODAL
// ============================================================
interface NewConversationModalProps {
  isOpen: boolean;
  phoneValue: string;
  onPhoneChange: (value: string) => void;
  onSubmit: () => void;
  onClose: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

/**
 * New conversation modal
 * Allows user to enter phone in any format - normalized internally to 11 digits (SSOT)
 */
export const NewConversationModal = React.memo(function NewConversationModal({
  isOpen,
  phoneValue,
  onPhoneChange,
  onSubmit,
  onClose,
  inputRef,
}: NewConversationModalProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onSubmit();
      } else if (e.key === 'Escape') {
        onClose();
      }
    },
    [onSubmit, onClose]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="New conversation"
    >
      <div
        className="bg-[var(--card)] rounded-xl shadow-xl p-6 w-full max-w-md mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[var(--foreground)]">New Conversation</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-[var(--muted)] transition-colors"
            aria-label="Close"
          >
            <FiX className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="new-phone"
              className="block text-sm font-medium text-[var(--muted-foreground)] mb-1"
            >
              Phone Number
            </label>
            <Input
              id="new-phone"
              ref={inputRef}
              type="tel"
              placeholder="Enter phone number (any format)"
              value={phoneValue}
              onChange={(e) => onPhoneChange(e.target.value)}
              onKeyDown={handleKeyDown}
              autoComplete="tel"
            />
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">
              Examples: (216) 428-1997, +1 216-428-1997, 2164281997
            </p>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={onSubmit} disabled={!phoneValue.trim()}>
              <FiSend className="w-4 h-4 mr-2" />
              Start Chat
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
});

// ============================================================
// DELETE CONFIRMATION MODAL
// ============================================================
interface DeleteConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  isDeleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Delete confirmation modal
 * Reusable modal for confirming delete operations
 */
export const DeleteConfirmationModal = React.memo(function DeleteConfirmationModal({
  isOpen,
  title,
  message,
  isDeleting,
  onConfirm,
  onClose,
}: DeleteConfirmationModalProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    },
    [isDeleting, onClose]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={isDeleting ? undefined : onClose}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="bg-[var(--card)] rounded-xl shadow-xl p-6 w-full max-w-md mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/30">
            <FiTrash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
          </div>
          <h2 className="text-lg font-semibold text-[var(--foreground)]">{title}</h2>
        </div>

        <p className="text-[var(--muted-foreground)] mb-6">{message}</p>

        <div className="flex gap-2 justify-end">
          <Button variant="outline" onClick={onClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={isDeleting}>
            {isDeleting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                Deleting...
              </>
            ) : (
              <>
                <FiTrash2 className="w-4 h-4 mr-2" />
                Delete
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
});

// ============================================================
// IMAGE PREVIEW MODAL
// ============================================================
interface ImagePreviewModalProps {
  imageUrl: string | null;
  onClose: () => void;
}

/**
 * Image preview modal
 */
export const ImagePreviewModal = React.memo(function ImagePreviewModal({
  imageUrl,
  onClose,
}: ImagePreviewModalProps) {
  const handleDownload = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (imageUrl) downloadImage(imageUrl);
    },
    [imageUrl]
  );

  if (!imageUrl) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <div className="relative max-w-[90vw] max-h-[90dvh] flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- Dynamic external URLs require native img */}
        <img
          src={imageUrl}
          alt="Preview"
          className="max-w-full max-h-[90dvh] object-contain rounded-lg"
          onClick={(e) => e.stopPropagation()}
        />
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
          aria-label="Close preview"
        >
          <FiX className="w-6 h-6" />
        </button>
        <button
          type="button"
          className="absolute bottom-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors flex items-center gap-2"
          onClick={handleDownload}
          aria-label="Download image"
        >
          <FiDownload className="w-5 h-5" />
          <span className="text-sm">Download</span>
        </button>
      </div>
    </div>
  );
});
