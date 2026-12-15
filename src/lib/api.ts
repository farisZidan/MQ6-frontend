import {
  DEFAULT_SETTINGS,
  type DashboardPayload,
  type DeviceStatusItem,
  type PaginatedResult,
  type SensorReading,
  type SystemEvent,
  type SystemSettings,
import {
  DEFAULT_SETTINGS,
  type DashboardPayload,
  type DeviceStatusItem,
  type PaginatedResult,
  type SensorReading,
  type SystemEvent,
  type SystemSettings,
} from '../shared/telemetry';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL;

const AUTH_STORAGE_KEY = 'mq6_access_token';

function readStoredToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage.getItem(AUTH_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

let memoryAuthToken: string | null = readStoredToken();

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        window.sessionStorage.setItem(AUTH_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        window.sessionStorage.setItem(AUTH_STORAGE_KEY, token);
      } else {
        window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

async function requestJson<T>(endpoint: string, init?: RequestInit): Promise<T> {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || data.error || `HTTP ${res.status}`;
    const err = new Error(message) as Error & {
    const message = Array.isArray(data.message)
      ? data.message.join(', ')
      : data.message || data.error || `HTTP ${res.status}`;
    const err = new Error(message) as Error & {
      status?: number;
      errors?: Record<string, string>;
    };
    err.status = res.status;
    err.errors = data.errors;
    throw err;
  }
  return data as T;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapSensorReading(raw: any): SensorReading {
  const deviceCode = raw?.deviceCode || raw?.device?.deviceCode || raw?.deviceId || '';
  return {
    id: raw?.readingId || raw?.id || `${deviceCode}-${raw?.capturedAt || ''}`,
    deviceId: raw?.deviceId || raw?.device?.id || '',
    deviceCode,
    deviceName: raw?.deviceName || raw?.device?.name,
    messageId: raw?.messageId,
    rawValue: Number(raw?.rawValue ?? 0),
    gasStatus: raw?.gasStatus || 'NORMAL',
    capturedAt: raw?.capturedAt || '',
    receivedAt: raw?.receivedAt,
  };
}

export function mapSystemEvent(raw: any): SystemEvent {
  const previousStatus = raw?.previousStatus ?? null;
  const currentStatus = raw?.currentStatus ?? raw?.newStatus ?? null;
  const fallbackStatus =
    raw?.eventType === 'DEVICE_ONLINE'
      ? 'ONLINE'
      : raw?.eventType === 'DEVICE_OFFLINE'
        ? 'OFFLINE'
        : '';

  return {
    id: raw?.eventId || raw?.id || `${raw?.deviceId || ''}-${raw?.occurredAt || ''}`,
    type: raw?.eventType || raw?.type || 'GAS_STATUS_CHANGED',
    deviceId: raw?.deviceId || '',
    deviceCode: raw?.deviceCode || raw?.device?.deviceCode || raw?.deviceId || '',
    deviceName: raw?.deviceName,
    previousStatus,
    newStatus: currentStatus ?? fallbackStatus,
    rawValue: raw?.rawValue,
    message: raw?.description || raw?.message || '',
    severity: raw?.severity || 'INFO',
    createdAt: raw?.occurredAt || raw?.createdAt || '',
  };
}

function mapDeviceStatusItem(d: any): DeviceStatusItem {
  return {
    deviceId: d?.id || d?.deviceId || '',
    deviceCode: d?.deviceCode || d?.id || '',
    name: d?.name || d?.deviceName || d?.deviceCode || '-',
    location: d?.location || '-',
    sensorType: 'MQ-6',
    status: d?.connectionStatus || d?.status || 'OFFLINE',
    last_seen_at: d?.lastSeenAt || d?.last_seen_at || '',
    firmwareVersion: d?.firmwareVersion,
    isActive: d?.isActive,
    lastRawValue: d?.lastRawValue ?? null,
    lastGasStatus: d?.lastGasStatus || 'NORMAL',
  };
}

function mapSystemSettings(raw: any): SystemSettings {
  return {
    warningThreshold: Number(raw?.warningThreshold ?? DEFAULT_SETTINGS.warningThreshold),
    dangerThreshold: Number(raw?.dangerThreshold ?? DEFAULT_SETTINGS.dangerThreshold),
    hysteresisMargin: Number(raw?.hysteresisMargin ?? DEFAULT_SETTINGS.hysteresisMargin),
    adcMaxValue: Number(raw?.adcMaxValue ?? DEFAULT_SETTINGS.adcMaxValue),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function fetchDashboard(): Promise<DashboardPayload> {
  // Load settings separately because the dashboard summary should reflect the current /settings values.
  // /dashboard returns a single deviceStatus while the summary strip shows counts across all devices.
  const [dashRes, devicesRes, settingsRes] = await Promise.all([
    requestJson<{ success: boolean; data: Record<string, unknown> }>('/api/v1/dashboard'),
    fetchDevicesStatus().catch(() => null),
    fetchSettings().catch(() => null),
  ]);

  const data = dashRes.data || {};
  const rawLatest = data.latestReading ?? data.lastReading;
  const lastReading = rawLatest ? mapSensorReading(rawLatest) : null;

  const rawEvents = Array.isArray(data.recentEvents) ? data.recentEvents : [];
  const recentEvents = rawEvents.map(mapSystemEvent);

  const singleDevice = data.deviceStatus as Record<string, unknown> | undefined;
  const fallbackOnline = singleDevice?.status === 'ONLINE' ? 1 : 0;
  const fallbackTotal = singleDevice ? 1 : 0;

  const thresholds: SystemSettings =
    settingsRes ??
    (data.thresholds ? mapSystemSettings(data.thresholds) : DEFAULT_SETTINGS);

  return {
    systemStatus:
      (data.systemStatus as DashboardPayload['systemStatus']) ??
      lastReading?.gasStatus ??
      'NORMAL',
    activeDevices:
      typeof data.activeDevices === 'number'
        ? data.activeDevices
        : (devicesRes?.onlineCount ?? fallbackOnline),
    totalDevices:
      typeof data.totalDevices === 'number'
        ? data.totalDevices
        : (devicesRes?.totalCount ?? fallbackTotal),
    lastReading,
    recentEvents,
    thresholds,
  };
}

export function fetchLatestSensor(): Promise<SensorReading | null> {
  return requestJson<{ success: boolean; data: unknown }>('/api/v1/sensors/latest').then((res) =>
    res.data ? mapSensorReading(res.data) : null
  );
}

export function fetchSensorHistory(params: {
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
  deviceCode?: string;
}): Promise<PaginatedResult<SensorReading>> {
  deviceCode?: string;
}): Promise<PaginatedResult<SensorReading>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.deviceCode && params.deviceCode !== 'ALL') {
    search.set('deviceCode', params.deviceCode);
  }
  const qs = search.toString();
  return requestJson<{ success: boolean; data: { items?: unknown[]; meta?: Record<string, number> } }>(
    `/api/v1/sensors/history${qs ? `?${qs}` : ''}`
  ).then((res) => {
    const data = res.data || {};
    const items = Array.isArray(data.items) ? data.items.map(mapSensorReading) : [];
    return {
      items,
      total: data.meta?.total ?? items.length,
      page: data.meta?.page ?? params.page ?? 1,
      limit: data.meta?.limit ?? params.limit ?? 50,
      totalPages: Math.max(1, data.meta?.totalPages ?? 1),
    };
  if (params.deviceCode && params.deviceCode !== 'ALL') {
    search.set('deviceCode', params.deviceCode);
  }
  const qs = search.toString();
  return requestJson<{ success: boolean; data: { items?: unknown[]; meta?: Record<string, number> } }>(
    `/api/v1/sensors/history${qs ? `?${qs}` : ''}`
  ).then((res) => {
    const data = res.data || {};
    const items = Array.isArray(data.items) ? data.items.map(mapSensorReading) : [];
    return {
      items,
      total: data.meta?.total ?? items.length,
      page: data.meta?.page ?? params.page ?? 1,
      limit: data.meta?.limit ?? params.limit ?? 50,
      totalPages: Math.max(1, data.meta?.totalPages ?? 1),
    };
  });
}

export function fetchDevicesStatus(): Promise<{
  devices: DeviceStatusItem[];
  onlineCount: number;
  totalCount: number;
}> {
  return requestJson<{ success: boolean; data: unknown[] }>('/api/v1/devices/status').then(
    (res) => {
      const rawDevices = Array.isArray(res.data) ? res.data : [];
      const devices = rawDevices.map(mapDeviceStatusItem);
      const onlineCount = devices.filter((d) => d.status === 'ONLINE').length;
      return {
        devices,
        onlineCount,
        totalCount: devices.length,
      };
    }
  );
  return requestJson<{ success: boolean; data: unknown[] }>('/api/v1/devices/status').then(
    (res) => {
      const rawDevices = Array.isArray(res.data) ? res.data : [];
      const devices = rawDevices.map(mapDeviceStatusItem);
      const onlineCount = devices.filter((d) => d.status === 'ONLINE').length;
      return {
        devices,
        onlineCount,
        totalCount: devices.length,
      };
    }
  );
}

export function fetchEvents(params: {
  page?: number;
  limit?: number;
  deviceCode?: string;
  deviceCode?: string;
}): Promise<PaginatedResult<SystemEvent>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.deviceCode && params.deviceCode !== 'ALL') {
    search.set('deviceCode', params.deviceCode);
  }
  const qs = search.toString();
  return requestJson<{ success: boolean; data: { items?: unknown[]; meta?: Record<string, number> } }>(
    `/api/v1/events${qs ? `?${qs}` : ''}`
  ).then((res) => {
    const data = res.data || {};
    const items = Array.isArray(data.items) ? data.items.map(mapSystemEvent) : [];
    return {
      items,
      total: data.meta?.total ?? items.length,
      page: data.meta?.page ?? params.page ?? 1,
      limit: data.meta?.limit ?? params.limit ?? 20,
      totalPages: Math.max(1, data.meta?.totalPages ?? 1),
    };
  if (params.deviceCode && params.deviceCode !== 'ALL') {
    search.set('deviceCode', params.deviceCode);
  }
  const qs = search.toString();
  return requestJson<{ success: boolean; data: { items?: unknown[]; meta?: Record<string, number> } }>(
    `/api/v1/events${qs ? `?${qs}` : ''}`
  ).then((res) => {
    const data = res.data || {};
    const items = Array.isArray(data.items) ? data.items.map(mapSystemEvent) : [];
    return {
      items,
      total: data.meta?.total ?? items.length,
      page: data.meta?.page ?? params.page ?? 1,
      limit: data.meta?.limit ?? params.limit ?? 20,
      totalPages: Math.max(1, data.meta?.totalPages ?? 1),
    };
  });
}

export function fetchHealth(): Promise<{
  status: string;
  timestamp: string;
  services: { database: string; backend: string };
}> {
  return requestJson('/api/v1/health');
export function fetchHealth(): Promise<{
  status: string;
  timestamp: string;
  services: { database: string; backend: string };
}> {
  return requestJson('/api/v1/health');
}

export function loginAdmin(username: string, password: string): Promise<string> {
export function loginAdmin(username: string, password: string): Promise<string> {
  return requestJson<{ success: boolean; data: { accessToken: string } }>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
    body: JSON.stringify({ username, password }),
  }).then((res) => {
    const token = res.data.accessToken;
    setAuthToken(token);
    return token;
  });
}

export function fetchSettings(): Promise<SystemSettings> {
  return requestJson<{ success: boolean; data: unknown }>('/api/v1/settings').then((res) =>
    mapSystemSettings(res.data)
  );
  return requestJson<{ success: boolean; data: unknown }>('/api/v1/settings').then((res) =>
    mapSystemSettings(res.data)
  );
}

export function saveSettings(settings: Partial<SystemSettings>): Promise<SystemSettings> {
  return requestJson<{ success: boolean; data: unknown }>('/api/v1/settings', {
export function saveSettings(settings: Partial<SystemSettings>): Promise<SystemSettings> {
  return requestJson<{ success: boolean; data: unknown }>('/api/v1/settings', {
    method: 'PATCH',
    body: JSON.stringify(settings),
  }).then((res) => mapSystemSettings(res.data));
  }).then((res) => mapSystemSettings(res.data));
}

export function formatTimeId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatDateTimeId(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatRelativeTimeId(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '-';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  return formatDateTimeId(iso);
}
