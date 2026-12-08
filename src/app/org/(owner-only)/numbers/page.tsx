'use client';

import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiCheck, FiX, FiLoader } from 'react-icons/fi';
import { Card, CardContent, CardHeader, CardTitle, StyledSelect } from '@/components/ui';
import { orgApiService, type OrgNumber, type OrgUser } from '@/lib/api/services/org.service';

export default function OrgNumbersPage() {
  const queryClient = useQueryClient();

  const {
    data: numbersData,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['org', 'numbers'],
    queryFn: () => orgApiService.getNumbers(),
    staleTime: 30_000,
  });

  const { data: usersData } = useQuery({
    queryKey: ['org', 'users'],
    queryFn: () => orgApiService.getUsers(),
    staleTime: 30_000,
  });

  const assignMutation = useMutation({
    mutationFn: ({ numberId, userId }: { numberId: number; userId: number | null }) =>
      orgApiService.assignNumber(numberId, userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['org', 'numbers'] }),
  });

  const numbers: OrgNumber[] = numbersData?.data ?? [];
  const allUsers: OrgUser[] = usersData?.data ?? [];
  const users = allUsers.filter((u) => u.role !== 'owner');

  if (isError)
    return (
      <div className="p-8 text-center text-[var(--danger)]">
        Failed to load numbers. Please try again.
      </div>
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--foreground)]">Phone Numbers</h1>
        <p className="text-[var(--muted-foreground)] mt-1">
          Manage and assign phone numbers to team members
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            Organization Numbers{' '}
            <span className="text-sm font-normal text-[var(--muted-foreground)] ml-2">
              ({numbers.length})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <FiLoader className="w-8 h-8 animate-spin text-[var(--primary-600)]" />
            </div>
          ) : numbers.length === 0 ? (
            <div className="text-center py-12 text-[var(--muted-foreground)]">
              No phone numbers assigned to your organization yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[var(--border)]">
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Number
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Country
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Type
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Assigned To
                    </th>
                    <th className="text-left py-3 px-4 font-medium text-[var(--muted-foreground)]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {numbers.map((num) => (
                    <tr
                      key={num.id}
                      className="border-b border-[var(--border)] hover:bg-[var(--muted)] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-sm font-medium text-[var(--foreground)]">
                        {num.phoneNumber}
                      </td>
                      <td className="py-3 px-4 text-[var(--muted-foreground)]">
                        {num.countryCode}
                      </td>
                      <td className="py-3 px-4 text-[var(--muted-foreground)] capitalize">
                        {num.numberType.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <StyledSelect
                          value={num.assignedUserId ? String(num.assignedUserId) : ''}
                          onChange={(v) =>
                            assignMutation.mutate({
                              numberId: num.id,
                              userId: v ? Number(v) : null,
                            })
                          }
                          disabled={assignMutation.isPending}
                          className="bg-[var(--card)] w-auto"
                        >
                          <option value="">Unassigned</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName}
                            </option>
                          ))}
                        </StyledSelect>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full ${
                            num.isActive
                              ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                              : 'bg-gray-100 text-gray-700 dark:bg-gray-900 dark:text-gray-300'
                          }`}
                        >
                          {num.isActive ? (
                            <FiCheck className="w-3 h-3" />
                          ) : (
                            <FiX className="w-3 h-3" />
                          )}
                          {num.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
