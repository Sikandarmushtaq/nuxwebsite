/**
 * Onboarding API Service
 * Public signup flow endpoints — typed, no `any`.
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '/api/proxy';

export class ApiValidationError extends Error {
  fields: Array<{ field: string; message: string }>;
  constructor(message: string, fields: Array<{ field: string; message: string }>) {
    super(message);
    this.name = 'ApiValidationError';
    this.fields = fields;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}/onboarding${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  const data = await res.json();

  if (!res.ok) {
    const details = data?.error?.details;
    if (Array.isArray(details) && details.length > 0) {
      throw new ApiValidationError(data.error.message, details);
    }
    throw new Error(data?.error?.message || `Request failed: ${res.status}`);
  }

  return data;
}

// ---------------------------------------------------------------------------
// Payload & Response Types
// ---------------------------------------------------------------------------

export interface CreateOrderPayload {
  businessName: string;
  businessNature: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessAddress?: string;
  businessWebsite?: string;
  password: string;
  confirmPassword: string;
  captchaToken: string;
  tosAccepted: boolean;
}

/** Simplified lead-capture signup payload (no account/numbers/payment). */
export interface CreateLeadPayload {
  contactName: string;
  contactEmail: string;
  whatsappNumber: string;
  campaign: string;
  quantityOfDialers: number;
  /** Feature keys the customer selected (e.g. 'voice_calls', 'whatsapp_calls'). */
  interestedFeatures: string[];
  captchaToken: string;
}

export interface OrderNumber {
  id: number;
  phoneNumber: string;
  countryCode: string;
  region: string | null;
  locality: string | null;
  numberType: string;
  monthlyCostCents: number;
  upfrontCostCents: number;
  provisioningStatus: string;
}

export interface OrderLineItem {
  id: number;
  itemType: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  metadata: Record<string, unknown> | null;
}

export interface SignupOrderData {
  id: number;
  businessName: string;
  businessNature: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessAddress: string | null;
  businessWebsite: string | null;
  status: string;
  smsCampaignRequested: boolean;
  paymentAmountCents: number;
  paymentCurrency: string;
  /**
   * True after the user has clicked the verify link in their inbox.
   * The checkout step gates on this — server returns a 400 with
   * `details[0].code === 'EMAIL_NOT_VERIFIED'` if false. The wizard
   * uses it to swap the "Pay" button for a "Verify email" prompt.
   */
  emailVerified: boolean;
  interestedFeatures?: string[];
  createdAt: string;
  numbers: OrderNumber[];
  lineItems: OrderLineItem[];
}

export interface AvailableNumber {
  phoneNumber: string;
  countryCode: string;
  region: string;
  locality: string;
  numberType: string;
  features: string[];
  monthlyCostCents: number;
  upfrontCostCents: number;
}

export interface SelectedNumberPayload {
  phoneNumber: string;
  countryCode: string;
  region?: string;
  locality?: string;
  numberType: string;
  monthlyCostCents: number;
  upfrontCostCents: number;
}

export interface NumberSearchParams {
  country_code: string;
  locality?: string;
  area_code?: string;
  number_type?: string;
  limit?: number;
}

export interface SmsCampaignPayload {
  legalCompanyName: string;
  companyRegistrationNumber: string;
  companyAddress: string;
  companyCountry: string;
  documents: Array<{ name: string; key: string; type: string; size: number }>;
}

export interface SignupStatusData {
  status: string;
  organizationId: number | null;
  contactEmail: string;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

class OnboardingApiService {
  async createOrder(
    data: CreateOrderPayload
  ): Promise<{ data: { order: SignupOrderData; token: string } }> {
    return request('/', { method: 'POST', body: JSON.stringify(data) });
  }

  async createLead(data: CreateLeadPayload): Promise<{ data: { order: SignupOrderData } }> {
    return request('/lead', { method: 'POST', body: JSON.stringify(data) });
  }

  async getOrder(token: string): Promise<{ data: SignupOrderData }> {
    return request(`/${token}`);
  }

  async updateBusiness(
    token: string,
    data: Partial<CreateOrderPayload>
  ): Promise<{ data: SignupOrderData }> {
    return request(`/${token}/business`, { method: 'PUT', body: JSON.stringify(data) });
  }

  async searchNumbers(params: NumberSearchParams): Promise<{ data: AvailableNumber[] }> {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined) query.set(k, String(v));
    });
    return request(`/numbers/search?${query.toString()}`);
  }

  async setNumbers(
    token: string,
    numbers: SelectedNumberPayload[]
  ): Promise<{ data: SignupOrderData }> {
    return request(`/${token}/numbers`, { method: 'PUT', body: JSON.stringify({ numbers }) });
  }

  async submitSmsCampaign(
    token: string,
    data: SmsCampaignPayload
  ): Promise<{ data: SignupOrderData }> {
    return request(`/${token}/sms-campaign`, { method: 'PUT', body: JSON.stringify(data) });
  }

  /**
   * Get a presigned PUT URL to upload a single SMS-campaign document
   * directly to object storage. The browser PUTs the raw file bytes to
   * `uploadUrl`; we then store `key` in the submitSmsCampaign payload.
   * 10-minute expiry on the URL covers a slow 10MB upload but no more.
   */
  async getSmsCampaignUploadUrl(
    token: string,
    file: { name: string; contentType: string; size: number }
  ): Promise<{ data: { uploadUrl: string; key: string } }> {
    return request(`/${token}/sms-campaign/upload-url`, {
      method: 'POST',
      body: JSON.stringify(file),
    });
  }

  async skipSmsCampaign(token: string): Promise<{ data: SignupOrderData }> {
    return request(`/${token}/sms-campaign/skip`, { method: 'POST' });
  }

  async createCheckout(token: string): Promise<{ data: { checkoutUrl: string } }> {
    return request(`/${token}/checkout`, { method: 'POST' });
  }

  async getStatus(token: string): Promise<{ data: SignupStatusData }> {
    return request(`/${token}/status`);
  }

  /**
   * Consume the single-use verify token from the user's inbox.
   * Returns `{alreadyVerified}` so the verify page can render the right
   * copy. Throws ApiValidationError / generic Error on invalid / expired
   * link; the verify page surfaces both as a single "link expired" state
   * with a "Resend verification" CTA.
   */
  async verifyEmail(
    verifyToken: string
  ): Promise<{ data: { signupToken: string | null; alreadyVerified: boolean } }> {
    return request(`/verify-email/${verifyToken}`, { method: 'POST' });
  }

  /**
   * Issue a fresh verify token and re-email the user. Rate-limited at
   * the API layer (3/10min). Caller should debounce the button so a
   * frustrated user can't burn the quota in two seconds.
   */
  async resendVerification(token: string): Promise<{ success: boolean }> {
    return request(`/${token}/resend-verification`, { method: 'POST' });
  }
}

export const onboardingApiService = new OnboardingApiService();
