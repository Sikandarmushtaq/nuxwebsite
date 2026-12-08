'use client';

/**
 * DNC (Do Not Call) List Management Page
 *
 * @module app/phone/auto-dialer/dnc/page
 */

import React, { useState, useCallback } from 'react';
import Link from 'next/link';
import { FiArrowLeft, FiPlus, FiTrash2, FiShield, FiSearch } from 'react-icons/fi';
import { Card, CardContent, Button, Input } from '@/components/ui';
import { PageTransition } from '@/components/phone';
import { useDncList, useAddDnc, useRemoveDnc } from '@/lib/hooks/useCampaigns';

export default function DncPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newNumbers, setNewNumbers] = useState('');
  const [newReason, setNewReason] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const { data, isLoading } = useDncList({ page, limit: 50, search: search || undefined });
  const addDnc = useAddDnc();
  const removeDnc = useRemoveDnc();

  const entries = data?.entries || [];

  const handleAdd = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const numbers = newNumbers
        .split(/[\n,]+/)
        .map((n) => n.trim())
        .filter(Boolean);
      if (numbers.length === 0) return;
      await addDnc.mutateAsync({ phoneNumbers: numbers, reason: newReason || undefined });
      setNewNumbers('');
      setNewReason('');
      setShowAdd(false);
    },
    [newNumbers, newReason, addDnc]
  );

  const handleRemoveSelected = useCallback(async () => {
    if (selected.size === 0) return;
    if (!confirm(`Remove ${selected.size} number(s) from DNC list?`)) return;
    await removeDnc.mutateAsync(Array.from(selected));
    setSelected(new Set());
  }, [selected, removeDnc]);

  const toggleSelect = useCallback((id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  return (
    <PageTransition>
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/phone/auto-dialer">
              <Button variant="ghost" size="sm">
                <FiArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold">Do Not Call List</h1>
              <p className="text-sm text-muted-foreground">
                Numbers blocked from AI dialing campaigns
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            {selected.size > 0 && (
              <Button variant="secondary" size="sm" onClick={handleRemoveSelected}>
                <FiTrash2 className="mr-2 h-4 w-4 text-red-400" />
                Remove {selected.size}
              </Button>
            )}
            <Button size="sm" onClick={() => setShowAdd(true)}>
              <FiPlus className="mr-2 h-4 w-4" />
              Add Numbers
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="relative max-w-sm">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search phone numbers..."
            className="w-full rounded-md border bg-background pl-9 pr-3 py-2 text-sm"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {/* Table */}
        {isLoading ? (
          <Card className="animate-pulse">
            <CardContent className="p-6">
              <div className="h-40 bg-muted rounded" />
            </CardContent>
          </Card>
        ) : entries.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <FiShield className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium mb-2">DNC list is empty</h3>
              <p className="text-sm text-muted-foreground">
                Add numbers that should never be called by AI campaigns.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="p-3 text-left w-8">
                      <input
                        type="checkbox"
                        onChange={(e) => {
                          e.target.checked
                            ? setSelected(new Set(entries.map((e) => e.id)))
                            : setSelected(new Set());
                        }}
                      />
                    </th>
                    <th className="p-3 text-left">Phone Number</th>
                    <th className="p-3 text-left">Reason</th>
                    <th className="p-3 text-left">Source</th>
                    <th className="p-3 text-left">Added</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-b hover:bg-muted/50">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selected.has(entry.id)}
                          onChange={() => toggleSelect(entry.id)}
                        />
                      </td>
                      <td className="p-3 font-mono">{entry.phoneNumber}</td>
                      <td className="p-3 text-muted-foreground">{entry.reason || '—'}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 text-xs rounded bg-muted">{entry.source}</span>
                      </td>
                      <td className="p-3 text-muted-foreground">
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="flex justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="px-4 py-2 text-sm text-muted-foreground">
              Page {page} of {data.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        )}

        {/* Add Numbers Modal */}
        {showAdd && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={() => setShowAdd(false)}
          >
            <Card className="max-w-lg w-full mx-4" onClick={(e) => e.stopPropagation()}>
              <CardContent className="p-6">
                <h2 className="text-lg font-semibold mb-4">Add to DNC List</h2>
                <form onSubmit={handleAdd} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      Phone Numbers (one per line or comma-separated)
                    </label>
                    <textarea
                      required
                      rows={5}
                      className="w-full rounded-md border bg-background px-3 py-2 text-sm font-mono"
                      value={newNumbers}
                      onChange={(e) => setNewNumbers(e.target.value)}
                      placeholder={'12164281997\n13125551234\n14155559999'}
                    />
                  </div>
                  <Input
                    label="Reason (optional)"
                    value={newReason}
                    onChange={(e) => setNewReason(e.target.value)}
                    placeholder="Customer requested no calls"
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={() => setShowAdd(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" disabled={addDnc.isPending}>
                      Add to DNC
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
