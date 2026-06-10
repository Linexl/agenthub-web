import type {
  SettingsState,
  WorkspaceDiffResponse,
  WorkspaceFileContentResponse,
  WorkspaceFileSaveResponse,
  WorkspaceRollbackResponse,
  WorkspaceSummaryResponse,
  WorkspaceTreeResponse,
  WorkspaceVersionCreateResponse,
  WorkspaceVersionsResponse,
} from './types';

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

export function requestWorkspaceSummary(settings: SettingsState, conversationId: string) {
  return requestJson<WorkspaceSummaryResponse>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/workspace/summary`);
}

export function requestWorkspaceTree(
  settings: SettingsState,
  conversationId: string,
  params: { compareTo?: 'previous' | 'current'; baseVersionId?: string; targetVersionId?: string } = {},
) {
  return requestJson<WorkspaceTreeResponse>(settings, workspaceUrl(conversationId, 'tree', params));
}

export function readWorkspaceFile(settings: SettingsState, conversationId: string, path: string) {
  return requestJson<WorkspaceFileContentResponse>(
    settings,
    workspaceUrl(conversationId, 'file', { path }),
  );
}

export function workspaceFileRawUrl(settings: SettingsState, conversationId: string, path: string) {
  return apiUrl(settings, workspaceUrl(conversationId, 'raw', { path }));
}

export function workspaceFileRawPathUrl(settings: SettingsState, conversationId: string, path: string) {
  const cleanPath = path.split(/[?#]/)[0];
  const encodedPath = cleanPath
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  return apiUrl(settings, `/api/conversations/${encodeURIComponent(conversationId)}/workspace/raw-path/${encodedPath}`);
}

export function requestPageTitle(settings: SettingsState, url: string) {
  return requestJson<{ title: string }>(settings, `/api/page-title?url=${encodeURIComponent(url)}`);
}

export function saveWorkspaceFile(
  settings: SettingsState,
  conversationId: string,
  input: { path: string; content: string; message?: string; baseVersionId?: string; baseUpdatedAt?: string },
) {
  return requestJson<WorkspaceFileSaveResponse>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/workspace/file`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function requestWorkspaceDiff(
  settings: SettingsState,
  conversationId: string,
  params: { path?: string; baseVersionId?: string; targetVersionId?: string } = {},
) {
  return requestJson<WorkspaceDiffResponse>(settings, workspaceUrl(conversationId, 'diff', params));
}

export function requestWorkspaceVersions(settings: SettingsState, conversationId: string, path?: string) {
  return requestJson<WorkspaceVersionsResponse>(settings, workspaceUrl(conversationId, 'versions', { path }));
}

export function createWorkspaceVersion(
  settings: SettingsState,
  conversationId: string,
  input: { kind?: string; title?: string; description?: string } = {},
) {
  return requestJson<WorkspaceVersionCreateResponse>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/workspace/version`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function rollbackWorkspaceVersion(settings: SettingsState, conversationId: string, versionId: string) {
  return requestJson<WorkspaceRollbackResponse>(settings, `/api/conversations/${encodeURIComponent(conversationId)}/workspace/rollback`, {
    method: 'POST',
    body: JSON.stringify({ versionId, createProtectionVersion: true }),
  });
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

function workspaceUrl(conversationId: string, endpoint: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return `/api/conversations/${encodeURIComponent(conversationId)}/workspace/${endpoint}${suffix}`;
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
