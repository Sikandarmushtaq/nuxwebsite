/**
 * Organization Portal API Service
 * Typed service for org dashboard, users, numbers, settings.
 */

import { apiClient } from '../client';
import type { AvailableNumber } from './onboarding.service';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OrgDashboard {
  organizationName: string;
  organizationStatus: 'pending' | 'active' | 'suspended';
  totalUsers: number;
  activeNumbers: number;
  smsCampaignStatus: string | null;
}

export interface OrgUser {
  id: number;
  fullName: string;
  email: string;
  role: 'owner' | 'manager' | 'user';
  status: 'active' | 'pending' | 'suspended';
  sipUsername: string | null;
  senderPhone: string | null;
  smsEnabled: boolean;
  waEnabled: boolean;
  /**
   * WhatsApp/contacts privacy mode. Server only sets this for role=user.
   * Owner/manager are never masked even if the column is set.
   */
  waPhoneMaskEnabled?: boolean;
  createdAt: string;
}

export interface CreateOrgUserData {
  fullName: string;
  email: string;
  password: string;
  senderPhone: string;
  role?: 'user' | 'manager';
}

export interface UpdateOrgUserData {
  fullName?: string;
  email?: string;
  password?: string;
  status?: 'active' | 'inactive';
}

export interface OrgNumber {
  id: number;
  phoneNumber: string;
  countryCode: string;
  numberType: 'local' | 'toll_free' | 'national';
  assignedUserId: number | null;
  assignedUserName: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface OrgSmsCampaign {
  status: 'pending' | 'in_review' | 'approved' | 'rejected' | 'more_info_needed';
  legalCompanyName: string;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

export interface OrgSettings {
  name: string;
  slug: string;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

class OrgApiService {
  async getDashboard(): Promise<{ success: boolean; data: OrgDashboard }> {
    return apiClient.get('/org/dashboard');
  }

  async getUsers(params?: {
    page?: number;
    limit?: number;
  }): Promise<{ success: boolean; data: OrgUser[]; meta: { total: number } }> {
    return apiClient.get('/org/users', {
      params: params as Record<string, string | number | boolean | undefined>,
    });
  }

  async createUser(data: CreateOrgUserData): Promise<{ success: boolean; data: OrgUser }> {
    return apiClient.post('/org/users', data);
  }

  async updateUser(
    id: number,
    data: UpdateOrgUserData
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/org/users/${id}`, data);
  }

  async deleteUser(id: number): Promise<{ success: boolean; message: string }> {
    return apiClient.delete(`/org/users/${id}`);
  }

  async getNumbers(): Promise<{ success: boolean; data: OrgNumber[] }> {
    return apiClient.get('/org/numbers');
  }

  async assignNumber(
    numberId: number,
    userId: number | null
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/org/numbers/${numberId}/assign`, { userId });
  }

  async searchNumbers(params: {
    country_code: string;
    area_code?: string;
    number_type?: string;
    limit?: number;
  }): Promise<{ success: boolean; data: AvailableNumber[] }> {
    return apiClient.get('/org/numbers/search', {
      params: params as Record<string, string | number | boolean | undefined>,
    });
  }

  async purchaseNumbers(
    numbers: Array<{
      phoneNumber: string;
      countryCode: string;
      numberType: string;
      monthlyCostCents: number;
      upfrontCostCents: number;
    }>
  ): Promise<{ success: boolean; data: { checkoutUrl: string } }> {
    return apiClient.post('/org/numbers/purchase', { numbers });
  }

  async getSmsCampaign(): Promise<{ success: boolean; data: OrgSmsCampaign | null }> {
    return apiClient.get('/org/sms-campaign');
  }

  async getSettings(): Promise<{ success: boolean; data: OrgSettings }> {
    return apiClient.get('/org/settings');
  }

  async updateSettings(data: { name?: string }): Promise<{ success: boolean; message: string }> {
    return apiClient.put('/org/settings', data);
  }
}

export const orgApiService = new OrgApiService();
