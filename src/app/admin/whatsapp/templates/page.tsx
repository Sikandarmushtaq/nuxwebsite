'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiRefreshCw, FiFileText, FiPlus, FiTrash2, FiX } from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { whatsappAdminService } from '@/lib/api/services/whatsapp.service';
import { toast } from 'sonner';
import { useAuthStore } from '@/lib/stores/auth';
import { OrgWaTemplatesManager } from '@/components/whatsapp';
import { StyledSelect } from '@/components/ui';

/**
 * /admin/whatsapp/templates — role-aware route, single (admin) shell.
 *
 *  - manager → OrgWaTemplatesManager: their own org's verified templates,
 *    synced provider-aware (YCloud or Meta) without surfacing the vendor.
 *  - admin   → AdminGlobalTemplatesView: legacy platform-wide Meta template
 *    manager with create/delete.
 *
 * Same role-switch pattern as the Settings/Numbers routes — keeps the manager
 * in the admin shell instead of bouncing them to /org/whatsapp/*.
 */
export default function WhatsAppTemplatesPage() {
  const { user } = useAuthStore();

  // Managers manage their OWN org's templates (org-scoped; on the shared
  // platform WABA they're prefix-namespaced per company). The platform super
  // admin gets the legacy global view.
  if (user?.role === 'manager') {
    return <OrgWaTemplatesManager />;
  }

  return <AdminGlobalTemplatesView />;
}

function getStatusColor(status: string): string {
  switch (status.toUpperCase()) {
    case 'APPROVED':
      return 'text-green-400 bg-green-500/20';
    case 'PENDING':
      return 'text-amber-400 bg-amber-500/20';
    case 'REJECTED':
      return 'text-red-400 bg-red-500/20';
    default:
      return 'text-[var(--muted-foreground)] bg-[var(--background)]';
  }
}

function getCategoryColor(category: string): string {
  switch (category.toUpperCase()) {
    case 'MARKETING':
      return 'text-purple-400 bg-purple-500/20';
    case 'UTILITY':
      return 'text-blue-400 bg-blue-500/20';
    case 'AUTHENTICATION':
      return 'text-amber-400 bg-amber-500/20';
    default:
      return 'text-[var(--muted-foreground)] bg-[var(--background)]';
  }
}

function AdminGlobalTemplatesView() {
  const queryClient = useQueryClient();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ name: string } | null>(null);
  const [createForm, setCreateForm] = useState({
    name: '',
    language: 'en_US',
    category: 'UTILITY',
    bodyText: '',
  });

  const { data: templates, isLoading } = useQuery({
    queryKey: ['wa-templates'],
    queryFn: () => whatsappAdminService.getTemplates(),
    staleTime: 60000,
  });

  const refreshMutation = useMutation({
    mutationFn: () => whatsappAdminService.refreshTemplates(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['wa-templates'] });
      toast.success(`Refreshed ${result.count} templates from Meta`);
    },
    onError: (err) => {
      toast.error(`Failed to refresh: ${err instanceof Error ? err.message : 'Unknown error'}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: () => whatsappAdminService.createTemplate(createForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-templates'] });
      toast.success('Template created — pending Meta approval');
      setShowCreateModal(false);
      setCreateForm({ name: '', language: 'en_US', category: 'UTILITY', bodyText: '' });
    },
    onError: (err) => {
      toast.error(`Failed to create: ${err instanceof Error ? err.message : 'Unknown error'}`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (templateName: string) => whatsappAdminService.deleteTemplate(templateName),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-templates'] });
      toast.success('Template deleted');
      setDeleteConfirm(null);
    },
    onError: (err) => {
      toast.error(`Failed to delete: ${err instanceof Error ? err.message : 'Unknown error'}`);
    },
  });

  const canCreate =
    createForm.name.trim() &&
    createForm.bodyText.trim() &&
    /^[a-z][a-z0-9_]*$/.test(createForm.name);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FaWhatsapp className="text-green-500" />
            WhatsApp Templates
          </h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-1">
            Create and manage message templates — requires Meta approval before use
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <FiPlus className="w-4 h-4" />
            Create Template
          </button>
          <button
            onClick={() => refreshMutation.mutate()}
            disabled={refreshMutation.isPending}
            className="flex items-center gap-2 px-3 py-2 text-sm border border-[var(--border)] rounded-lg hover:bg-[var(--card)]"
          >
            <FiRefreshCw className={`w-4 h-4 ${refreshMutation.isPending ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Templates Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500" />
        </div>
      ) : !templates || templates.length === 0 ? (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-12 text-center">
          <FiFileText className="w-12 h-12 mx-auto text-[var(--muted-foreground)] mb-3" />
          <h3 className="text-lg font-semibold mb-1">No templates found</h3>
          <p className="text-sm text-[var(--muted-foreground)] mb-4">
            Create your first template or refresh from Meta.
          </p>
          <div className="flex gap-2 justify-center">
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              Create Template
            </button>
            <button
              onClick={() => refreshMutation.mutate()}
              className="px-4 py-2 text-sm border border-[var(--border)] rounded-lg hover:bg-[var(--card)]"
            >
              Refresh from Meta
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((template) => (
            <div
              key={`${template.templateId}-${template.language}`}
              className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-sm">{template.name}</h3>
                  <p className="text-xs text-[var(--muted-foreground)]">{template.language}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(template.status)}`}
                  >
                    {template.status}
                  </span>
                  <button
                    onClick={() => setDeleteConfirm({ name: template.name })}
                    className="p-1 rounded hover:bg-red-500/20 text-[var(--muted-foreground)] hover:text-red-400"
                    title="Delete template"
                  >
                    <FiTrash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <span
                className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${getCategoryColor(template.category)}`}
              >
                {template.category}
              </span>

              {template.components && template.components.length > 0 && (
                <div className="space-y-1">
                  {template.components.map((comp, i) => {
                    const c = comp as Record<string, unknown>;
                    const type = c.type as string;
                    const text = c.text as string | undefined;
                    if (!type || !text) return null;
                    return (
                      <div key={i} className="text-xs">
                        <span className="uppercase text-[var(--muted-foreground)] font-medium">
                          {type}:{' '}
                        </span>
                        <span className="text-[var(--foreground)]">
                          {text.slice(0, 120)}
                          {text.length > 120 ? '...' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="text-xs text-[var(--muted-foreground)]">
                ID: {template.templateId}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Template Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-6 max-w-lg w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Create Template</h3>
              <button onClick={() => setShowCreateModal(false)}>
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Template Name</label>
                <input
                  type="text"
                  value={createForm.name}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
                    }))
                  }
                  placeholder="e.g., order_confirmation"
                  className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-lg text-sm"
                />
                <p className="text-xs text-[var(--muted-foreground)] mt-1">
                  Lowercase, underscores only
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Language</label>
                  <StyledSelect
                    value={createForm.language}
                    onChange={(v) => setCreateForm((f) => ({ ...f, language: v }))}
                    className="bg-[var(--background)]"
                  >
                    <option value="en_US">English (US)</option>
                    <option value="en_GB">English (UK)</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="ar">Arabic</option>
                    <option value="pt_BR">Portuguese (BR)</option>
                    <option value="de">German</option>
                    <option value="ms">Malay</option>
                  </StyledSelect>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Category</label>
                  <StyledSelect
                    value={createForm.category}
                    onChange={(v) => setCreateForm((f) => ({ ...f, category: v }))}
                    className="bg-[var(--background)]"
                  >
                    <option value="UTILITY">Utility</option>
                    <option value="MARKETING">Marketing</option>
                    <option value="AUTHENTICATION">Authentication</option>
                  </StyledSelect>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Body Text</label>
                <textarea
                  value={createForm.bodyText}
                  onChange={(e) => setCreateForm((f) => ({ ...f, bodyText: e.target.value }))}
                  placeholder="Hello {{1}}, your order {{2}} has been confirmed."
                  rows={4}
                  className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-lg text-sm resize-none"
                />
                <p className="text-xs text-[var(--muted-foreground)] mt-1">
                  Use {'{{1}}'}, {'{{2}}'} etc. for variables. Max 1024 characters.
                </p>
              </div>
            </div>

            <div className="flex gap-2 justify-end mt-6">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-3 py-1.5 text-sm border border-[var(--border)] rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => createMutation.mutate()}
                disabled={!canCreate || createMutation.isPending}
                className="px-4 py-1.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Template'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-lg font-semibold mb-2">Delete Template?</h3>
            <p className="text-sm text-[var(--muted-foreground)] mb-4">
              This will permanently delete{' '}
              <span className="text-[var(--foreground)] font-medium">{deleteConfirm.name}</span>{' '}
              from Meta. This cannot be undone.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-3 py-1.5 text-sm border border-[var(--border)] rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteMutation.mutate(deleteConfirm.name)}
                disabled={deleteMutation.isPending}
                className="px-3 py-1.5 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
