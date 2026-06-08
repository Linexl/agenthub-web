import type { SettingsState } from './types';

export function apiBaseUrl(settings: SettingsState) {
  return normalizeApiBaseUrl(settings.apiBaseUrl);
}

export function apiUrl(settings: SettingsState, path: string) {
  const url = `${apiBaseUrl(settings)}${path.startsWith('/') ? path : `/${path}`}`;
  return withAuthToken(url);
}

export async function requestJson<T>(settings: SettingsState, path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(apiUrl(settings, path), {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const message = typeof data.error === 'string'
      ? data.error
      : typeof data.message === 'string'
        ? data.message
        : `HTTP ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

export function openTurnEventSource(settings: SettingsState, conversationId: string, turnId: string, streamUrl?: string) {
  const path = streamUrl || `/api/conversations/${encodeURIComponent(conversationId)}/events?turnId=${encodeURIComponent(turnId)}`;
  return new EventSource(apiUrl(settings, path));
}

function withAuthToken(url: string) {
  const token = authToken();
  if (!token) return url;
  const parsed = new URL(url);
  if (!parsed.searchParams.has('token')) {
    parsed.searchParams.set('token', token);
  }
  return parsed.toString();
}

function authToken() {
  try {
    return localStorage.getItem('agenthub.authToken')?.trim() || '';
  } catch {
    return '';
  }
}

export function normalizeApiBaseUrl(value: string | undefined) {
  const fallback = 'http://127.0.0.1:3001';
  const raw = String(value || '').trim();
  if (!raw) return fallback;
  try {
    const url = new URL(raw);
    if (url.protocol === 'ws:' || url.protocol === 'wss:') {
      url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
      if (url.port === '8765') url.port = '3001';
    }
    url.pathname = url.pathname.replace(/\/+$/, '');
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return fallback;
  }
}
