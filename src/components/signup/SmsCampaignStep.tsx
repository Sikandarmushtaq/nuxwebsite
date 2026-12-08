'use client';

import React, { useState, useRef, useCallback } from 'react';
import { FiUpload, FiFile, FiX, FiAlertCircle, FiArrowLeft, FiLoader } from 'react-icons/fi';
import { useSubmitSmsCampaign, useSkipSmsCampaign } from '@/lib/hooks/useSignup';
import { onboardingApiService } from '@/lib/api/services/onboarding.service';
import { Card, CardContent, Input, Button } from '@/components/ui';
import type { SignupOrderData } from '@/lib/api/services/onboarding.service';

interface Props {
  token: string;
  order: SignupOrderData;
  onBack?: () => void;
  onContinue?: () => void;
}

interface UploadedFile {
  name: string;
  key: string;
  type: string;
  size: number;
  // Per-file upload lifecycle. `uploading` shows a spinner in the row;
  // `error` surfaces the failure inline so a single bad file doesn't
  // block the whole batch. `key` is the server-assigned object-storage
  // key — empty string until the upload-URL request returns.
  uploading?: boolean;
  error?: string;
}

const ACCEPTED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const ACCEPTED_EXTENSIONS = '.pdf,.jpg,.jpeg,.png,.docx';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_TOTAL_SIZE = 50 * 1024 * 1024; // 50 MB

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SmsCampaignStep({ token, order, onBack, onContinue }: Props) {
  const [smsNumbers, setSmsNumbers] = useState<Set<string>>(
    () => new Set(order.numbers.map((n) => n.phoneNumber))
  );
  const [form, setForm] = useState({
    legalCompanyName: order.businessName,
    companyRegistrationNumber: '',
    companyAddress: order.businessAddress || '',
    companyCountry: 'US',
  });
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [fileError, setFileError] = useState('');
  const [formError, setFormError] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const submitMutation = useSubmitSmsCampaign(token);
  const skipMutation = useSkipSmsCampaign(token);

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);

  /**
   * Validate, then upload each file directly to object storage via a
   * server-issued presigned PUT URL. Each file is added to local state
   * immediately with `uploading: true` so the user sees a spinner row;
   * the row updates with the real `key` (and `uploading: false`) on
   * success, or `error` on failure. Files that error out stay in the
   * list with the error visible — the user can remove and re-try
   * individually, no need to start over.
   */
  const processFiles = useCallback(
    async (fileList: FileList | File[]) => {
      setFileError('');
      const incoming = Array.from(fileList);

      // Pre-flight validation (synchronous — same rules the server
      // enforces in createSmsCampaignUploadUrl). Rejecting up front
      // avoids burning a presigned URL request on a file we'd refuse.
      let runningTotal = totalSize;
      for (const file of incoming) {
        if (!ACCEPTED_TYPES.includes(file.type)) {
          setFileError(`"${file.name}" is not a supported file type. Use PDF, JPG, PNG, or DOCX.`);
          return;
        }
        if (file.size > MAX_FILE_SIZE) {
          setFileError(`"${file.name}" exceeds the 10 MB file size limit.`);
          return;
        }
        runningTotal += file.size;
        if (runningTotal > MAX_TOTAL_SIZE) {
          setFileError('Total upload size exceeds 50 MB.');
          return;
        }
      }

      // Insert each file as `uploading` so the UI reflects in-flight
      // work immediately, then await each upload in turn. Sequential
      // (not parallel) keeps the UX honest about progress and avoids a
      // burst that could hit the rate limit on createOrderLimiter.
      for (const file of incoming) {
        const placeholder: UploadedFile = {
          name: file.name,
          key: '',
          type: file.type,
          size: file.size,
          uploading: true,
        };
        setFiles((prev) => [...prev, placeholder]);

        try {
          const urlRes = await onboardingApiService.getSmsCampaignUploadUrl(token, {
            name: file.name,
            contentType: file.type,
            size: file.size,
          });
          const { uploadUrl, key } = urlRes.data;

          // Direct browser→S3 PUT. ContentType MUST match what we
          // signed for; the presigned URL is bound to it. No auth
          // header — the signature in the URL is the credential.
          const putRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type },
            body: file,
          });
          if (!putRes.ok) {
            throw new Error(`Upload failed (HTTP ${putRes.status})`);
          }

          setFiles((prev) =>
            prev.map((f) =>
              f === placeholder ? { ...f, key, uploading: false, error: undefined } : f
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed';
          setFiles((prev) =>
            prev.map((f) => (f === placeholder ? { ...f, uploading: false, error: msg } : f))
          );
        }
      }
    },
    [token, totalSize]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      if (e.dataTransfer.files.length > 0) {
        processFiles(e.dataTransfer.files);
      }
    },
    [processFiles]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const removeFile = useCallback((index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setFileError('');
  }, []);

  // Submit gate state. Block submit while any file is still uploading;
  // ignore files with errors when sending (user should remove them).
  const isUploading = files.some((f) => f.uploading);
  const uploadedFiles = files.filter((f) => !f.uploading && !f.error && f.key);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFileError('');

    if (smsNumbers.size === 0) {
      setFormError('Please enable at least one number for SMS.');
      return;
    }
    if (!form.legalCompanyName.trim()) {
      setFormError('Legal company name is required.');
      return;
    }
    if (isUploading) {
      setFileError('Wait for all files to finish uploading.');
      return;
    }
    if (uploadedFiles.length === 0) {
      setFileError(
        'Please upload at least one document (company registration, proof of business, etc.)'
      );
      return;
    }
    // Send only successfully-uploaded files. The server cross-checks
    // each key against object storage before accepting, so a stray
    // failed-but-not-removed entry wouldn't sneak through anyway.
    await submitMutation.mutateAsync({
      ...form,
      documents: uploadedFiles.map(({ name, key, type, size }) => ({
        name,
        key,
        type,
        size,
      })),
    });
    onContinue?.();
  };

  const handleSkip = async () => {
    await skipMutation.mutateAsync();
    onContinue?.();
  };

  return (
    <div className="max-w-2xl mx-auto">
      <Card>
        <CardContent className="p-8">
          <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">
            SMS Campaign Registration
          </h2>
          <p className="text-[var(--muted-foreground)] mb-6 text-sm">
            Register a phone number for SMS messaging. This is optional — you can skip and add it
            later.
          </p>

          {formError && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-[var(--danger)]/30 bg-[var(--danger)]/10 p-4">
              <FiAlertCircle className="w-5 h-5 text-[var(--danger)] mt-0.5 shrink-0" />
              <p className="text-sm text-[var(--danger)]">{formError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Number toggle list */}
            <div>
              <label className="block text-sm font-medium text-[var(--foreground)] mb-1.5">
                Enable SMS on <span className="text-[var(--danger)]">*</span>
              </label>
              <p className="text-xs text-[var(--muted-foreground)] mb-3">
                Toggle which numbers should be registered for SMS messaging.
              </p>
              <div className="rounded-lg border border-[var(--border)] divide-y divide-[var(--border)]">
                {order.numbers.map((num) => {
                  const enabled = smsNumbers.has(num.phoneNumber);
                  return (
                    <label
                      key={num.phoneNumber}
                      className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-[var(--muted)]/50 transition-colors first:rounded-t-lg last:rounded-b-lg"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm font-medium text-[var(--foreground)]">
                          {num.phoneNumber}
                        </span>
                        <span className="text-xs text-[var(--muted-foreground)]">
                          {num.countryCode} &middot; {num.numberType}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => {
                          setSmsNumbers((prev) => {
                            const next = new Set(prev);
                            if (next.has(num.phoneNumber)) next.delete(num.phoneNumber);
                            else next.add(num.phoneNumber);
                            return next;
                          });
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                          enabled ? 'bg-[var(--primary-600)]' : 'bg-[var(--muted-foreground)]/30'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform ${
                            enabled ? 'translate-x-[22px]' : 'translate-x-[2px]'
                          } mt-[2px]`}
                        />
                      </button>
                    </label>
                  );
                })}
              </div>
              {smsNumbers.size > 0 && (
                <p className="mt-2 text-xs text-[var(--primary-600)] font-medium">
                  {smsNumbers.size} of {order.numbers.length} number
                  {order.numbers.length !== 1 ? 's' : ''} selected
                </p>
              )}
            </div>

            {/* Legal-info + documents only matter when the user actually
                wants SMS on at least one number. Hiding them when the
                toggle list is empty avoids dragging the customer through
                EIN / address / doc-upload they don't need — and matches
                the bottom-row UX where the only available action becomes
                "Continue without SMS". */}
            {smsNumbers.size === 0 ? (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 p-4 text-sm text-[var(--muted-foreground)]">
                Toggle SMS on at least one number above to register an SMS campaign, or continue
                without — you can enable SMS later from settings.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    label="Legal Company Name"
                    value={form.legalCompanyName}
                    onChange={(e) => setForm({ ...form, legalCompanyName: e.target.value })}
                    required
                  />
                  <Input
                    label="EIN / Tax ID"
                    value={form.companyRegistrationNumber}
                    onChange={(e) =>
                      setForm({ ...form, companyRegistrationNumber: e.target.value })
                    }
                    placeholder="e.g. 12-3456789"
                    hint="Optional — speeds up carrier approval"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sms-company-address"
                    className="block text-sm font-medium text-[var(--foreground)] mb-1.5"
                  >
                    Company Address
                  </label>
                  <textarea
                    id="sms-company-address"
                    value={form.companyAddress}
                    onChange={(e) => setForm({ ...form, companyAddress: e.target.value })}
                    className="flex w-full rounded-lg border border-[var(--border)] bg-[var(--input)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)] focus:border-transparent"
                    rows={2}
                  />
                </div>

                {/* Document Upload */}
                <div>
                  <label className="block text-sm font-medium text-[var(--foreground)] mb-1.5">
                    Documents <span className="text-[var(--danger)]">*</span>
                  </label>
                  <p className="text-xs text-[var(--muted-foreground)] mb-3">
                    Business license, company registration, or letter of authorization. PDF, JPG,
                    PNG, or DOCX (max 10 MB each).
                  </p>

                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                    className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 cursor-pointer transition-colors ${
                      isDragOver
                        ? 'border-[var(--primary-600)] bg-[var(--primary-600)]/5'
                        : 'border-[var(--border)] hover:border-[var(--muted-foreground)]/50'
                    }`}
                  >
                    <FiUpload
                      className={`w-8 h-8 mb-3 ${isDragOver ? 'text-[var(--primary-600)]' : 'text-[var(--muted-foreground)]'}`}
                    />
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      {isDragOver ? 'Drop files here' : 'Click to upload or drag and drop'}
                    </p>
                    <p className="text-xs text-[var(--muted-foreground)] mt-1">
                      PDF, JPG, PNG, DOCX up to 10 MB
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPTED_EXTENSIONS}
                      multiple
                      onChange={(e) => {
                        if (e.target.files) processFiles(e.target.files);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </div>

                  {fileError && (
                    <div className="mt-2 flex items-start gap-2 text-sm text-[var(--danger)]">
                      <FiAlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                      <span>{fileError}</span>
                    </div>
                  )}

                  {files.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {files.map((file, index) => (
                        <div
                          // `key` is empty during the in-flight upload, so a
                          // stable React key needs name + size + index. Don't
                          // use array index alone — sequential uploads would
                          // collide on remount.
                          key={`${file.name}-${file.size}-${index}`}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                            file.error
                              ? 'border-[var(--danger)]/40 bg-[var(--danger)]/5'
                              : 'border-[var(--border)] bg-[var(--muted)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {file.uploading ? (
                              <FiLoader className="w-4 h-4 text-[var(--primary-600)] shrink-0 animate-spin" />
                            ) : file.error ? (
                              <FiAlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                            ) : (
                              <FiFile className="w-4 h-4 text-[var(--muted-foreground)] shrink-0" />
                            )}
                            <span className="text-sm text-[var(--foreground)] truncate">
                              {file.name}
                            </span>
                            <span className="text-xs text-[var(--muted-foreground)] shrink-0">
                              {formatFileSize(file.size)}
                            </span>
                            {file.uploading && (
                              <span className="text-xs text-[var(--primary-600)] shrink-0">
                                Uploading…
                              </span>
                            )}
                            {file.error && (
                              <span
                                className="text-xs text-[var(--danger)] truncate"
                                title={file.error}
                              >
                                {file.error}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeFile(index);
                            }}
                            className="text-[var(--muted-foreground)] hover:text-[var(--danger)] transition-colors ml-2"
                            aria-label={`Remove ${file.name}`}
                          >
                            <FiX className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {files.length} file{files.length !== 1 ? 's' : ''} (
                        {formatFileSize(totalSize)})
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Bottom action row.
                - When the user has no SMS toggles enabled, we show a
                  single "Continue without SMS" button (hits the skip
                  endpoint). That's the one path that makes sense and
                  saves them from clicking the wrong option.
                - When at least one number is toggled, both Submit and
                  Skip stay available — Submit goes through the
                  legal-info + docs validation, Skip is the escape hatch. */}
            <div className="flex gap-3 pt-4">
              {onBack && (
                <Button type="button" variant="outline" onClick={onBack} className="flex-shrink-0">
                  <FiArrowLeft className="w-4 h-4" />
                </Button>
              )}
              {smsNumbers.size === 0 ? (
                <Button
                  type="button"
                  onClick={handleSkip}
                  loading={skipMutation.isPending}
                  disabled={skipMutation.isPending}
                  className="flex-1"
                >
                  Continue without SMS
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleSkip}
                    loading={skipMutation.isPending}
                    className="flex-1"
                  >
                    Skip SMS
                  </Button>
                  <Button
                    type="submit"
                    loading={submitMutation.isPending}
                    disabled={submitMutation.isPending || isUploading}
                    className="flex-1"
                  >
                    {submitMutation.isPending
                      ? 'Submitting...'
                      : isUploading
                        ? 'Uploading files…'
                        : 'Submit & Continue'}
                  </Button>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
