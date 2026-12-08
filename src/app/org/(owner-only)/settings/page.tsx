'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiSave, FiCheck } from 'react-icons/fi';
import { Card, CardContent, CardHeader, CardTitle, Button, Input } from '@/components/ui';
import { orgApiService } from '@/lib/api/services/org.service';

export default function OrgSettingsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  const { data: settings, isError } = useQuery({
    queryKey: ['org', 'settings'],
    queryFn: () => orgApiService.getSettings(),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (settings?.data?.name) setName(settings.data.name);
  }, [settings?.data?.name]);

  const updateMutation = useMutation({
    mutationFn: (data: { name: string }) => orgApiService.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org'] });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    },
  });

  if (isError)
    return (
      <div className="p-8 text-center text-[var(--danger)]">
        Failed to load settings. Please try again.
      </div>
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--foreground)]">Organization Settings</h1>
        <p className="text-[var(--muted-foreground)] mt-1">Manage your organization details</p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>General</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <label
              htmlFor="orgName"
              className="block text-sm font-medium text-[var(--foreground)] mb-1"
            >
              Organization Name
            </label>
            <Input
              id="orgName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your organization name"
            />
          </div>

          {settings?.data && (
            <div className="rounded-lg border border-[var(--border)] p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-[var(--muted-foreground)]">Slug</span>
                <span className="font-mono text-[var(--foreground)]">{settings.data.slug}</span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <Button
              onClick={() => updateMutation.mutate({ name })}
              disabled={updateMutation.isPending}
              loading={updateMutation.isPending}
            >
              <FiSave className="w-4 h-4" /> Save Changes
            </Button>
            {showSuccess && (
              <span className="flex items-center gap-1 text-sm text-green-600 dark:text-green-400">
                <FiCheck className="w-4 h-4" /> Settings saved
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
