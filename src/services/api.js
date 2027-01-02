function normalizeApiBase(value) {
  const base = (value || '/api').trim().replace(/\/+$/, '');

  try {
    const url = new URL(base, 'http://localhost');
    if (url.pathname === '/') {
      return `${base}/api`;
    }
  } catch {
    // Keep relative or malformed values unchanged for the existing request behavior.
  }

  return base;
}

const API_BASE = normalizeApiBase(import.meta.env.VITE_API_BASE_URL);
const TOKEN_KEY = 'eveno-auth-token-v1';

export function getAuthToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token && !options.skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message = payload?.message || `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return payload;
}

export const evenoApi = {
  health: () => request('/health', { skipAuth: true }),

  // Auth
  signup: ({ name, email, password, upiId }) =>
    request('/auth/signup', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ name, email, password, upiId }),
    }),

  login: ({ email, password }) =>
    request('/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    }),

  googleAuth: (credential) =>
    request('/auth/google', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ credential }),
    }),

  getMe: () => request('/auth/me'),

  updateMe: (patch) =>
    request('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Rooms
  listRooms: () => request('/rooms'),

  createRoom: ({ name, currency, members }) =>
    request('/rooms', {
      method: 'POST',
      body: JSON.stringify({ name, currency, members }),
    }),

  getRoom: (roomId) => request(`/rooms/${roomId}`),

  previewInvite: (inviteCode) =>
    request(`/rooms/invite/${encodeURIComponent(inviteCode.trim())}`, {
      skipAuth: true,
    }),

  joinRoom: (inviteCode) =>
    request(`/rooms/invite/${encodeURIComponent(inviteCode.trim())}/join`, {
      method: 'POST',
    }),

  addMember: (roomId, { name, upiId, email }) =>
    request(`/rooms/${roomId}/members`, {
      method: 'POST',
      body: JSON.stringify({ name, upiId, email }),
    }),

  deactivateMember: (roomId, memberId) =>
    request(`/rooms/${roomId}/members/${memberId}/deactivate`, {
      method: 'PATCH',
    }),

  addExpense: (roomId, payload, idempotencyKey) =>
    request(`/rooms/${roomId}/expenses`, {
      method: 'POST',
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
      body: JSON.stringify(payload),
    }),

  updateExpense: (roomId, expenseId, payload) =>
    request(`/rooms/${roomId}/expenses/${expenseId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteExpense: (roomId, expenseId) =>
    request(`/rooms/${roomId}/expenses/${expenseId}`, {
      method: 'DELETE',
    }),

  getBalances: (roomId) => request(`/rooms/${roomId}/balances`),

  createSettlement: (roomId, payload) =>
    request(`/rooms/${roomId}/settlements`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSettlement: (roomId, settlementId, payload) =>
    request(`/rooms/${roomId}/settlements/${settlementId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Personal expenses (standalone, not tied to any room)
  listPersonalExpenses: () => request('/personal-expenses'),

  createPersonalExpense: (payload) =>
    request('/personal-expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePersonalExpense: (id, payload) =>
    request(`/personal-expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deletePersonalExpense: (id) =>
    request(`/personal-expenses/${id}`, {
      method: 'DELETE',
    }),

  // Recurring room bills
  listRecurringBills: (roomId) => request(`/rooms/${roomId}/recurring`),

  createRecurringBill: (roomId, payload) =>
    request(`/rooms/${roomId}/recurring`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRecurringBill: (roomId, recurringId, payload) =>
    request(`/rooms/${roomId}/recurring/${recurringId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteRecurringBill: (roomId, recurringId) =>
    request(`/rooms/${roomId}/recurring/${recurringId}`, {
      method: 'DELETE',
    }),

  runDueRecurringBills: (roomId) =>
    request(`/rooms/${roomId}/recurring/run-due`, {
      method: 'POST',
    }),

  // Recurring personal expenses & income
  listRecurringPersonal: () => request('/personal-expenses/recurring'),

  createRecurringPersonal: (payload) =>
    request('/personal-expenses/recurring', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRecurringPersonal: (recurringId, payload) =>
    request(`/personal-expenses/recurring/${recurringId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteRecurringPersonal: (recurringId) =>
    request(`/personal-expenses/recurring/${recurringId}`, {
      method: 'DELETE',
    }),

  runDueRecurringPersonal: () =>
    request('/personal-expenses/recurring/run-due', {
      method: 'POST',
    }),
};
