/**
 * Need It - Backend API Service
 * Connects the web frontend to the Django REST API via Vite's proxy (/api)
 */

const TOKEN_KEY = 'needit_auth_token';

// Dev: empty base -> Vite proxy forwards /api to Django.
// Prod: set VITE_API_URL to the deployed backend origin (e.g. https://needit-api.onrender.com).
const API_BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const USER_KEY = 'needit_user_data';

function apiUrl(endpoint: string): string {
  if (import.meta.env.PROD && !API_BASE) {
    throw new Error(
      'Production API is not configured. Set VITE_API_URL to the Render API origin in Cloudflare Pages and redeploy.'
    );
  }
  return `${API_BASE}/api${endpoint}`;
}

async function fetchApi(endpoint: string, options: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(apiUrl(endpoint), options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(
        'Could not reach the Need It API. Check VITE_API_URL, backend availability, and the backend CORS allowlist.'
      );
    }
    throw error;
  }
}

export const getStoredToken = (): string | null => {
  return localStorage.getItem(TOKEN_KEY);
};

export const setStoredAuth = (token: string, user: any) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
};

export const clearStoredAuth = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

export const getStoredUser = () => {
  const data = localStorage.getItem(USER_KEY);
  try {
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
};

async function apiFetch<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';

  if (token) {
    headers['Authorization'] = `Token ${token}`;
  }

  const response = await fetchApi(endpoint, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return {} as T;
  }

  const text = await response.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text };
  }

  if (!response.ok) {
    if (response.status === 401) {
      clearStoredAuth();
    }
    const errorMsg = data.detail || (typeof data === 'object' ? JSON.stringify(data) : 'API Error');
    const error = new Error(errorMsg);
    Object.assign(error, { status: response.status, data });
    throw error;
  }

  return data as T;
}

async function apiFetchBlob(endpoint: string): Promise<Blob> {
  const token = getStoredToken();
  const response = await fetchApi(endpoint, {
    headers: token ? { Authorization: `Token ${token}` } : {},
  });
  if (!response.ok) {
    const text = await response.text();
    let data: any;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { detail: text };
    }
    if (response.status === 401) clearStoredAuth();
    throw new Error(data.detail || 'Could not load image.');
  }
  return response.blob();
}

export const api = {
  // --- Auth ---
  // Google Workspace sign-in: the backend verifies the ID token against
  // GOOGLE_CLIENT_ID, enforces the @sastra.ac.in hosted domain, and
  // auto-verifies the student. `role` is required only on FIRST sign-in.
  async googleLogin(idToken: string, role?: 'customer' | 'helper') {
    const res = await apiFetch<{ token: string; user: any }>('/auth/google/', {
      method: 'POST',
      body: JSON.stringify({ id_token: idToken, role }),
    });
    setStoredAuth(res.token, res.user);
    return res;
  },

  async getMe() {
    return apiFetch('/me/');
  },

  async becomeHelper() {
    return apiFetch<any>('/helper-registration/', { method: 'POST' });
  },

  async logout() {
    try {
      await apiFetch('/auth/logout/', { method: 'POST' });
    } finally {
      clearStoredAuth();
    }
  },

  // --- Orders & Requests ---
  async getFeed() {
    return apiFetch<any[]>('/feed/');
  },

  async getMyRequests(scope?: 'customer' | 'helper') {
    const query = scope ? `?scope=${scope}` : '';
    return apiFetch<any[]>(`/requests/${query}`);
  },

  async getRequest(id: string | number) {
    return apiFetch<any>(`/requests/${id}/`);
  },

  async createRequest(payload: {
    neededBy: string;
    pickupPoint: string;
    isUrgent?: boolean;
    expectedTotal: number;
    items: Array<{
      name: string;
      quantity: number;
      expectedPrice: number;
      notes?: string;
    }>;
  }) {
    return apiFetch<any>('/requests/create/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async acceptRequest(id: string | number) {
    return apiFetch<{ id: number; status: string }>(`/requests/${id}/accept/`, {
      method: 'POST',
    });
  },

  async proposeDeadline(id: string | number, neededBy: string) {
    return apiFetch<{ id: number; status: string; proposedNeededBy: string }>(
      `/requests/${id}/propose-deadline/`,
      { method: 'POST', body: JSON.stringify({ neededBy }) },
    );
  },

  async respondToDeadline(id: string | number, approve: boolean) {
    return apiFetch<{ id: number; status: string; neededBy: string }>(
      `/requests/${id}/respond-deadline/`,
      { method: 'POST', body: JSON.stringify({ approve }) },
    );
  },

  async markPurchased(id: string | number) {
    return apiFetch<{ id: number; status: string }>(`/requests/${id}/mark-purchased/`, {
      method: 'POST',
    });
  },

  async releaseRequest(id: string | number) {
    return apiFetch<{ id: number; status: string }>(`/requests/${id}/release/`, {
      method: 'POST',
    });
  },

  async cancelRequest(id: string | number, reason = '', helperAgree = false) {
    return apiFetch<{ id: number; status: string }>(`/requests/${id}/cancel/`, {
      method: 'POST',
      body: JSON.stringify({ reason, helperAgree }),
    });
  },

  async proposePrice(requestId: string | number, itemId: string | number, actualPrice: number, evidencePhotoUrl?: string) {
    return apiFetch(`/requests/${requestId}/items/${itemId}/propose-price/`, {
      method: 'POST',
      body: JSON.stringify({ actualPrice, evidencePhotoUrl }),
    });
  },

  async getUploadSignature() {
    return apiFetch<{ cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string }>(
      '/uploads/signature/'
    );
  },

  /** Direct browser→Cloudinary signed upload. Returns the secure_url to attach
   *  as evidence — our server signs, Cloudinary stores. */
  async uploadEvidencePhoto(file: File): Promise<string> {
    const sig = await this.getUploadSignature();
    const form = new FormData();
    form.append('file', file);
    form.append('api_key', sig.apiKey);
    form.append('timestamp', String(sig.timestamp));
    form.append('folder', sig.folder);
    form.append('signature', sig.signature);
    const resp = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
      method: 'POST',
      body: form,
    });
    if (!resp.ok) {
      throw new Error('Photo upload failed. Try again.');
    }
    const data = await resp.json();
    return data.secure_url as string;
  },

  async approvePrice(requestId: string | number, itemIds?: number[]) {
    return apiFetch(`/requests/${requestId}/approve-price/`, {
      method: 'POST',
      body: JSON.stringify({ itemIds: itemIds || [] }),
    });
  },

  async markUnavailable(requestId: string | number, itemId: string | number) {
    return apiFetch(`/requests/${requestId}/items/${itemId}/unavailable/`, {
      method: 'POST',
    });
  },

  async proposeReplacement(requestId: string | number, itemId: string | number, data: {
    name: string;
    price: number;
    photoUrl?: string;
    reason?: string;
  }) {
    return apiFetch(`/requests/${requestId}/items/${itemId}/replacement/`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async approveReplacement(requestId: string | number, itemId: string | number, approved = true) {
    return apiFetch(`/requests/${requestId}/items/${itemId}/approve-replacement/`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    });
  },

  async confirmHandover(requestId: string | number, code: string) {
    return apiFetch<{ id: number; status: string }>(`/requests/${requestId}/confirm-handover/`, {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

    // Trust: one rating per order per rater, completed orders only (PR #34).
    // 409 = already rated — callers treat that as "submitted".
    async rate(orderId: string | number, stars: number, note = '') {
      return apiFetch<{ detail?: string }>(`/orders/${orderId}/rate/`, {
        method: 'POST',
        body: JSON.stringify({ stars, note }),
      });
    },

  // --- Payments ---
  async getPaymentStatus(orderId: string | number) {
    return apiFetch<{
      status: string;
      item_cost?: number;
      helper_fee?: number;
      total?: number;
      provider?: string;
      payment_url?: string | null;
      can_pay?: boolean;
      helper_qr_available?: boolean;
      helper_qr_url?: string;
      maximum_total?: number;
      customer_confirmed?: boolean;
      helper_confirmed?: boolean;
    }>(`/orders/${orderId}/payment-status/`);
  },

  async pay(orderId: string | number, helperFee: number) {
    return apiFetch<{
      status: string;
      total: number;
      provider: string;
      paymentUrl?: string | null;
      helperQrUrl?: string;
      customer_confirmed: boolean;
      helper_confirmed: boolean;
    }>(`/orders/${orderId}/pay/`, {
      method: 'POST',
      body: JSON.stringify({ helperFee }),
    });
  },

  async confirmPayment(orderId: string | number) {
    return apiFetch<{
      status: string;
      customer_confirmed: boolean;
      helper_confirmed: boolean;
    }>(`/orders/${orderId}/confirm-payment/`, {
      method: 'POST',
    });
  },

  // --- Chat Messages ---
  async getMessages(orderId: string | number) {
    return apiFetch<any[]>(`/orders/${orderId}/messages/`);
  },

    async sendMessage(orderId: string | number, text: string, photoUrl?: string) {
      return apiFetch<any>(`/orders/${orderId}/messages/`, {
        method: 'POST',
        body: JSON.stringify(photoUrl ? { text, photoUrl } : { text }),
      });
    },

  // --- Payouts (merchant of record) ---
  async getAdminPayouts(status: 'due' | 'paid' | 'all' = 'due') {
    return apiFetch<any[]>(`/admin/payouts/?status=${status}`);
  },

  async markPayoutPaid(payoutId: number, utr: string) {
    return apiFetch<any>(`/admin/payouts/${payoutId}/mark-paid/`, {
      method: 'POST',
      body: JSON.stringify({ utr }),
    });
  },

  async getEarnings() {
    return apiFetch<{ dueTotal: number; paidTotal: number; payouts: any[] }>('/earnings/');
  },

  async updateMe(data: { upi_id?: string; hostel_block?: string; pickup_point?: string }) {
    return apiFetch('/me/', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async listNotifications() {
    return apiFetch<{ unreadCount: number; notifications: any[] }>('/notifications/');
  },

  async markNotificationRead(id: number | string) {
    return apiFetch(`/notifications/${id}/read/`, { method: 'POST' });
  },

  async markAllNotificationsRead() {
    return apiFetch('/notifications/read-all/', { method: 'POST' });
  },

  async fileReport(payload: { orderId: number; issueType: string; details: string; priority?: string }) {
    return apiFetch<any>('/reports/file/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // --- Collateral (D12) ---
  async getCollateralStatus() {
    return apiFetch<{
      collateralBalance: number;
      verifiedCollateralBalance: number;
      registrationStatus: string;
      registrationMessage: string;
      role: string;
      isVerifiedStudent: boolean;
    }>('/collateral/');
  },

  async getHelperRegistration() {
    return apiFetch<any>('/helper-registration/');
  },

  // --- Private helper availability ---
  async listAvailability() {
    return apiFetch<{
      windows: Array<{ id: number; date: string; timeWindow: string; status: string }>;
    }>('/availability/');
  },

  async addAvailability(date: string, timeWindow: string) {
    return apiFetch<{ id: number; date: string; timeWindow: string; status: string }>(
      '/availability/add/',
      {
        method: 'POST',
        body: JSON.stringify({ date, timeWindow }),
      },
    );
  },

  async deleteAvailability(id: number) {
    return apiFetch(`/availability/${id}/`, { method: 'DELETE' });
  },

  async getHelperDeposits() {
    return apiFetch<any[]>('/collateral-deposits/');
  },

  async submitCollateralDeposit(amount: number, transferReference: string) {
    return apiFetch<any>('/collateral-deposits/', {
      method: 'POST',
      body: JSON.stringify({ amount, transferReference }),
    });
  },

  async uploadHelperQr(file: File) {
    const form = new FormData();
    form.append('image', file);
    return apiFetch<any>('/helper-qr/', { method: 'POST', body: form });
  },

  async getHelperQr(orderId: string | number) {
    return apiFetchBlob(`/orders/${orderId}/helper-qr/`);
  },

  async getCollateralDepositQr() {
    return apiFetchBlob('/collateral-deposit-qr/');
  },

  async getAdminCollateralQrStatus() {
    return apiFetch<{ configured: boolean }>('/admin/collateral-deposit-qr/');
  },

  async uploadAdminCollateralQr(file: File) {
    const form = new FormData();
    form.append('image', file);
    return apiFetch<any>('/admin/collateral-deposit-qr/', { method: 'PUT', body: form });
  },

  async getAdminCollateralDeposits(status = 'pending') {
    return apiFetch<any[]>(`/admin/collateral-deposits/?status=${status}`);
  },

  async decideAdminCollateralDeposit(id: number, decision: 'approve' | 'decline', note: string) {
    return apiFetch<any>(`/admin/collateral-deposits/${id}/decision/`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    });
  },

  async getAdminReimbursements(status = 'open') {
    return apiFetch<any[]>(`/admin/reimbursements/?status=${status}`);
  },

  async decideAdminReimbursement(
    id: number,
    decision: 'reimburse' | 'awaiting_funds' | 'dismiss',
    note: string,
    refundReference = '',
  ) {
    return apiFetch<any>(`/admin/reimbursements/${id}/decision/`, {
      method: 'POST',
      body: JSON.stringify({ decision, note, refundReference }),
    });
  },

  // --- Mobile Staff Admin (D13) ---
  async getAdminOverview() {
    return apiFetch<{ openOrders: number; activeOrders: number; totalUsers: number; pendingReports: number }>('/admin/overview/');
  },

  async getAdminReports() {
    return apiFetch<{ reports: any[] }>('/admin/reports/');
  },

  async resolveAdminReport(reportId: number, status: string) {
    return apiFetch<any>(`/admin/reports/${reportId}/resolve/`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  },

  async setHelperCollateral(userId: number, amount: number) {
    return apiFetch<any>(`/admin/collateral/${userId}/`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
  },
};

