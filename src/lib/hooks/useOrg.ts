/**
 * Organization Portal React Query Hooks
 * Typed queries/mutations for org dashboard, users, numbers, SMS campaign, settings.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  orgApiService,
  type OrgDashboard,
  type OrgUser,
  type OrgNumber,
  type OrgSmsCampaign,
  type OrgSettings,
  type CreateOrgUserData,
  type UpdateOrgUserData,
} from '@/lib/api/services/org.service';
import type { AvailableNumber } from '@/lib/api/services/onboarding.service';

// ---------------------------------------------------------------------------
// Query Keys
// ---------------------------------------------------------------------------

export const orgKeys = {
  all: ['org'] as const,
  dashboard: ['org', 'dashboard'] as const,
  users: (params?: { page?: number; limit?: number }) =>
    ['org', 'users', params] as const,
  numbers: ['org', 'numbers'] as const,
  smsCampaign: ['org', 'sms-campaign'] as const,
  settings: ['org', 'settings'] as const,
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export function useOrgDashboard() {
  return useQuery<OrgDashboard>({
    queryKey: orgKeys.dashboard,
    queryFn: async () => {
      const res = await orgApiService.getDashboard();
      return res.data;
    },
    staleTime: 30_000,
  });
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export function useOrgUsers(params?: { page?: number; limit?: number }) {
  return useQuery({
    queryKey: orgKeys.users(params),
    queryFn: () => orgApiService.getUsers(params),
    staleTime: 30_000,
  });
}

export function useCreateOrgUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateOrgUserData) => orgApiService.createUser(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org', 'users'] });
      queryClient.invalidateQueries({ queryKey: orgKeys.numbers });
      queryClient.invalidateQueries({ queryKey: orgKeys.dashboard });
    },
  });
}

export function useUpdateOrgUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateOrgUserData }) =>
      orgApiService.updateUser(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org', 'users'] });
    },
  });
}

export function useDeleteOrgUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => orgApiService.deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org', 'users'] });
      queryClient.invalidateQueries({ queryKey: orgKeys.dashboard });
    },
  });
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

export function useOrgNumbers() {
  return useQuery<OrgNumber[]>({
    queryKey: orgKeys.numbers,
    queryFn: async () => {
      const res = await orgApiService.getNumbers();
      return res.data;
    },
    staleTime: 30_000,
  });
}

export function useAssignNumber() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ numberId, userId }: { numberId: number; userId: number | null }) =>
      orgApiService.assignNumber(numberId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.numbers });
    },
  });
}

export function useSearchOrgNumbers() {
  return useMutation({
    mutationFn: (params: {
      country_code: string;
      area_code?: string;
      number_type?: string;
      limit?: number;
    }) => orgApiService.searchNumbers(params),
  });
}

export function usePurchaseNumbers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      numbers: Array<{
        phoneNumber: string;
        countryCode: string;
        numberType: string;
        monthlyCostCents: number;
        upfrontCostCents: number;
      }>,
    ) => orgApiService.purchaseNumbers(numbers),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.numbers });
      queryClient.invalidateQueries({ queryKey: orgKeys.dashboard });
    },
  });
}

// ---------------------------------------------------------------------------
// SMS Campaign
// ---------------------------------------------------------------------------

export function useOrgSmsCampaign() {
  return useQuery<OrgSmsCampaign | null>({
    queryKey: orgKeys.smsCampaign,
    queryFn: async () => {
      const res = await orgApiService.getSmsCampaign();
      return res.data;
    },
    staleTime: 60_000,
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export function useOrgSettings() {
  return useQuery<OrgSettings>({
    queryKey: orgKeys.settings,
    queryFn: async () => {
      const res = await orgApiService.getSettings();
      return res.data;
    },
    staleTime: 60_000,
  });
}

export function useUpdateOrgSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { name?: string }) => orgApiService.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.settings });
      queryClient.invalidateQueries({ queryKey: orgKeys.dashboard });
    },
  });
}
