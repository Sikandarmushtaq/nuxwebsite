/**
 * Superadmin API Service
 * Typed service for superadmin billing, orders, and SMS review endpoints.
 */

import { apiClient } from '../client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Sanitized per-org Telnyx sub-account status (never carries any secret). */
export interface TelnyxSubAccountStatus {
  provisioned: boolean;
  status: 'provisioning' | 'active' | 'disabled' | 'failed' | null;
  managedAccountId: string | null;
  hasKeycard: boolean;
  tenDlc: {
    brandId: string | null;
    campaignId: string | null;
    campaignStatus: string | null;
  };
}

export interface PricingPlan {
  id: number;
  planType: 'number' | 'sms_service' | 'platform_fee' | 'setup_fee';
  countryCode: string | null;
  numberType: 'local' | 'toll_free' | 'national' | null;
  name: string;
  description: string | null;
  monthlyPriceCents: number;
  upfrontPriceCents: number;
  currency: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePricingPlanData {
  planType: PricingPlan['planType'];
  countryCode?: string;
  numberType?: 'local' | 'toll_free' | 'national';
  name: string;
  description?: string;
  monthlyPriceCents: number;
  upfrontPriceCents: number;
  currency?: string;
}

export interface UpdatePricingPlanData extends Partial<CreatePricingPlanData> {
  isActive?: boolean;
}

export interface SignupOrder {
  id: number;
  businessName: string;
  businessNature: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessAddress: string | null;
  businessWebsite: string | null;
  // Lead-capture fields (simplified signup) — null on full-account orders.
  whatsappNumber: string | null;
  campaign: string | null;
  quantityOfDialers: number | null;
  interestedFeatures?: string[];
  // Admin "seen" tracking — null seenAt = not reviewed yet (shows as NEW).
  seenAt: string | null;
  seenBy: number | null;
  seenByName: string | null;
  status: string;
  stripeCustomerId: string | null;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  paymentAmountCents: number;
  paymentCurrency: string;
  paidAt: string | null;
  smsCampaignRequested: boolean;
  /**
   * SMS campaign review id for this order, when one exists. The admin
   * order-detail page renders this as a "View SMS Campaign Review" link
   * so the reviewer doesn't have to navigate via /admin/signups/reviews
   * and search by company name to find the linked record.
   */
  smsReviewId: number | null;
  /**
   * True once the customer has clicked the verify link in their inbox.
   * Surfaced on the order detail page so admins can tell at a glance
   * whether a pre-payment order is stuck because the verify email
   * bounced/landed in spam, vs the customer simply abandoning.
   */
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  organizationId: number | null;
  adminUserId: number | null;
  ipAddress: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface OrdersResponse {
  success: boolean;
  data: SignupOrder[];
  meta: { total: number; totalPages: number };
}

export interface RevenueStats {
  totalOrders: number;
  activeOrders: number;
  pendingOrders: number;
  failedOrders: number;
  totalRevenueCents: number;
}

export interface SmsReview {
  id: number;
  orderId: number;
  legalCompanyName: string;
  businessName: string;
  contactName: string;
  contactEmail: string;
  companyRegistrationNumber: string | null;
  companyAddress: string | null;
  companyCountry: string | null;
  documents: Array<{ name: string; key: string; type: string; size: number }>;
  status: 'pending' | 'in_review' | 'approved' | 'rejected' | 'more_info_needed';
  reviewedBy: number | null;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SmsReviewStats {
  pending: number;
  inReview: number;
  approved: number;
  rejected: number;
  moreInfoNeeded: number;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

class SuperadminApiService {
  // Pricing
  async getPricingPlans(): Promise<{ success: boolean; data: PricingPlan[] }> {
    return apiClient.get('/admin/billing/pricing');
  }

  async createPricingPlan(
    data: CreatePricingPlanData
  ): Promise<{ success: boolean; data: PricingPlan }> {
    return apiClient.post('/admin/billing/pricing', data);
  }

  async updatePricingPlan(
    id: number,
    data: UpdatePricingPlanData
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/billing/pricing/${id}`, data);
  }

  async deletePricingPlan(id: number): Promise<{ success: boolean; message: string }> {
    return apiClient.delete(`/admin/billing/pricing/${id}`);
  }

  // Orders
  async getOrders(params?: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
  }): Promise<OrdersResponse> {
    return apiClient.get('/admin/billing/orders', {
      params: params as Record<string, string | number | boolean | undefined>,
    });
  }

  async getOrder(id: number): Promise<{ success: boolean; data: SignupOrder }> {
    return apiClient.get(`/admin/billing/orders/${id}`);
  }

  /** Mark a signup request seen (reviewed) or clear it. */
  async markOrderSeen(id: number, seen: boolean): Promise<{ success: boolean; data: SignupOrder }> {
    return apiClient.put(`/admin/billing/orders/${id}/seen`, { seen });
  }

  async getRevenueStats(): Promise<{ success: boolean; data: RevenueStats }> {
    return apiClient.get('/admin/billing/orders/stats');
  }

  // SMS Reviews
  async getSmsReviews(params?: {
    status?: string;
    page?: number;
  }): Promise<{ success: boolean; data: SmsReview[] }> {
    return apiClient.get('/admin/signup-reviews', {
      params: params as Record<string, string | number | boolean | undefined>,
    });
  }

  async getSmsReview(id: number): Promise<{ success: boolean; data: SmsReview }> {
    return apiClient.get(`/admin/signup-reviews/${id}`);
  }

  async getSmsReviewStats(): Promise<{ success: boolean; data: SmsReviewStats }> {
    return apiClient.get('/admin/signup-reviews/stats');
  }

  async approveSmsReview(
    id: number,
    notes?: string
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/${id}/approve`, { notes });
  }

  async rejectSmsReview(
    id: number,
    rejectionReason: string
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/${id}/reject`, { rejectionReason });
  }

  async requestMoreInfo(id: number, notes: string): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/${id}/request-info`, { notes });
  }

  // Order Authorization
  async authorizeOrder(
    orderId: number,
    enableSms?: boolean
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/orders/${orderId}/authorize`, {
      enableSms: enableSms ?? false,
    });
  }

  /**
   * Reject a pending signup order. The server releases purchased Telnyx
   * numbers, refunds any Stripe payment, marks the order rejected, and
   * emails the customer. `reason` shows up verbatim in the rejection email,
   * so write it as customer-facing copy.
   */
  async rejectOrder(
    orderId: number,
    reason: string
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/orders/${orderId}/reject`, { reason });
  }

  /**
   * Retry a Telnyx purchase for one failed number on an order. Used when
   * the auto-retry chain (0/5/30s) on signup gave up. Server returns 400
   * if the number is already purchased / released — the UI button only
   * shows for `pending`/`failed` rows.
   */
  async retryNumberPurchase(
    orderId: number,
    numberId: number
  ): Promise<{ success: boolean; message: string }> {
    return apiClient.post(
      `/admin/signup-reviews/orders/${orderId}/numbers/${numberId}/retry-purchase`,
      {}
    );
  }

  // ── Telnyx sub-account kill-switch (per-org fraud isolation) ────────────────

  async getOrgTelnyxSubAccount(
    orgId: number
  ): Promise<{ success: boolean; data: TelnyxSubAccountStatus }> {
    return apiClient.get(`/admin/signup-reviews/orgs/${orgId}/telnyx-subaccount`);
  }

  async disableOrgTelnyxSubAccount(orgId: number): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/orgs/${orgId}/telnyx-subaccount/disable`, {});
  }

  async enableOrgTelnyxSubAccount(orgId: number): Promise<{ success: boolean; message: string }> {
    return apiClient.put(`/admin/signup-reviews/orgs/${orgId}/telnyx-subaccount/enable`, {});
  }

  async refreshOrgTelnyx10dlc(
    orgId: number
  ): Promise<{
    success: boolean;
    data: { campaignStatus: string | null; numbersAssigned: number };
  }> {
    return apiClient.post(
      `/admin/signup-reviews/orgs/${orgId}/telnyx-subaccount/10dlc/refresh`,
      {}
    );
  }
}

export const superadminApiService = new SuperadminApiService();
