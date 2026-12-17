const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('kejora_token');
}

export function setAuthSession(token: string, user: { id: string; name: string; username: string; role: string }) {
  localStorage.setItem('kejora_token', token);
  localStorage.setItem('kejora_user', JSON.stringify(user));
}

export function getStoredUser(): { id: string; name: string; username: string; role: 'CASHIER' | 'SUPERVISOR' | 'OWNER' } | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('kejora_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('kejora_token');
  localStorage.removeItem('kejora_user');
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && path !== '/auth/login') {
    clearAuthSession();
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.location.href = '/';
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(json.message)
      ? json.message.join(', ')
      : json.error?.message || json.message || 'Terjadi kesalahan pada server.';
    throw new Error(msg);
  }
  return json;
}

export function formatRp(amount: number | string): string {
  const num = Number(amount || 0);
  return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}
