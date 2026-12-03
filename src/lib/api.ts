import type {
  DashboardPayload,
  DeviceConnectionStatus,
  DeviceStatusItem,
  PaginatedResult,
  SensorReading,
  SystemEvent,
  SystemSettings,
} from '../shared/telemetry';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://mq6-api.home-lab-server.web.id';

let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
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
    const err = new Error(data.message || data.error || `HTTP ${res.status}`) as Error & {
      status?: number;
      errors?: Record<string, string>;
    };
    err.status = res.status;
    err.errors = data.errors;
    throw err;
  }
  return data as T;
}

export function fetchDashboard(): Promise<DashboardPayload> {
  return requestJson<{ success: boolean; data: DashboardPayload }>('/api/v1/dashboard').then((res) => {
    const data = res.data;
    if (data && data.lastReading) {
      return {
        ...data,
        lastReading: {
          ...data.lastReading,
          deviceCode: data.lastReading.deviceCode || data.lastReading.deviceId,
        },
      };
    }
    if (data && Array.isArray(data.recentEvents)) {
      return {
        ...data,
        recentEvents: data.recentEvents.map((e: any) => ({
          ...e,
          deviceCode: e.deviceCode || e.deviceId,
        })),
      };
    }
    return data;
  });
}

export function fetchSensorHistory(params: {
  page?: number;
  limit?: number;
  from?: string;
  to?: string;
  deviceId?: string;
}): Promise<PaginatedResult<SensorReading> & { thresholds: SystemSettings; devices: string[] }> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.deviceId && params.deviceId !== 'ALL') search.set('deviceId', params.deviceId);
  return requestJson<{ success: boolean; data: any }>(`/api/v1/sensors/history?${search.toString()}`).then((res) => {
    const data = res.data;
    if (data && Array.isArray(data.items)) {
      return {
        ...data,
        items: data.items.map((r: any) => ({
          ...r,
          deviceCode: r.deviceCode || r.deviceId,
        })),
      };
    }
    return data;
  });
}

export function postSensorReading(payload: { deviceId: string; rawValue: number }) {
  return requestJson('/api/v1/sensors/readings', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchDevicesStatus(): Promise<{
  devices: DeviceStatusItem[];
  onlineCount: number;
  totalCount: number;
}> {
  return requestJson<{ success: boolean; data: any }>('/api/v1/devices/status').then((res) => {
    const devices = res.data;
    const onlineCount = Array.isArray(devices) ? devices.filter((d: any) => d.connectionStatus === 'ONLINE').length : 0;
    return {
      devices: Array.isArray(devices) ? devices.map((d: any) => ({
        deviceId: d.deviceCode || d.id,
        deviceCode: d.deviceCode || d.id,
        name: d.name,
        location: d.location || '-',
        sensorType: 'MQ-6',
        status: d.connectionStatus,
        last_seen_at: d.lastSeenAt || new Date().toISOString(),
        lastRawValue: null,
        lastGasStatus: 'NORMAL',
      })) : [],
      onlineCount,
      totalCount: Array.isArray(devices) ? devices.length : 0,
    };
  });
}

export function updateDeviceStatus(deviceId: string, status: DeviceConnectionStatus) {
  return requestJson(`/api/v1/devices/${encodeURIComponent(deviceId)}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export function fetchEvents(params: {
  page?: number;
  limit?: number;
  severity?: string;
}): Promise<PaginatedResult<SystemEvent>> {
  const search = new URLSearchParams();
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  if (params.severity && params.severity !== 'ALL') search.set('severity', params.severity);
  return requestJson<{ success: boolean; data: any }>(`/api/v1/events?${search.toString()}`).then((res) => {
    const data = res.data;
    if (data && Array.isArray(data.items)) {
      return {
        items: data.items.map((e: any) => ({
          id: e.id,
          type: e.eventType || 'GAS_STATUS_CHANGE',
          deviceId: e.deviceId,
          deviceCode: e.deviceCode || e.deviceId,
          previousStatus: e.previousStatus,
          newStatus: e.currentStatus || e.newStatus,
          message: e.description,
          severity: e.severity,
          createdAt: e.occurredAt || e.createdAt,
        })),
        total: data.meta?.total || data.items.length,
        page: data.meta?.page || params.page || 1,
        limit: data.meta?.limit || params.limit || 20,
        totalPages: data.meta?.totalPages || 1,
      };
    }
    return { items: [], total: 0, page: 1, limit: 20, totalPages: 1 };
  });
}

export function fetchAuthStatus(): Promise<{
  configured: boolean;
  source: 'env' | 'claimed' | 'unclaimed';
  authenticated: boolean;
}> {
  return Promise.resolve({
    configured: true,
    source: 'claimed',
    authenticated: Boolean(getAuthToken()),
  });
}

export async function setupAdminPasscode(passcode: string): Promise<string> {
  return loginAdminPasscode(passcode);
}

export function loginAdminPasscode(passcode: string): Promise<string> {
  return requestJson<{ success: boolean; data: { accessToken: string } }>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: passcode }),
  }).then((res) => {
    const token = res.data.accessToken;
    setAuthToken(token);
    return token;
  });
}

export function fetchSettings(): Promise<SystemSettings> {
  return requestJson<{ success: boolean; data: SystemSettings }>('/api/v1/settings').then((res) => res.data);
}

export function saveSettings(settings: SystemSettings): Promise<SystemSettings> {
  return requestJson<{ success: boolean; data: SystemSettings }>('/api/v1/settings', {
    method: 'PATCH',
    body: JSON.stringify(settings),
  }).then((res) => res.data);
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
