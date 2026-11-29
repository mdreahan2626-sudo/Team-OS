import { useAuthStore } from '../stores/authStore';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export async function apiFetch(path, init = {}) {
  const { token, logout } = useAuthStore.getState();
  const headers = new Headers(init.headers);

  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
  });

  const isAuthAttempt = path.startsWith('/api/auth/login') || path.startsWith('/api/auth/signup');

  if (res.status === 401 && !isAuthAttempt) {
    logout();
    throw new ApiError(401, 'Session expired');
  }

  if (res.status === 204) {
    return undefined;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error || 'Request failed', data.details);
  }

  return data;
}
