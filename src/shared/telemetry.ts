export type GasStatus = 'NORMAL' | 'WARNING' | 'DANGER';
export type DeviceConnectionStatus = 'ONLINE' | 'OFFLINE';
export type EventSeverity = 'INFO' | 'WARNING' | 'DANGER';
export type EventType =
  | 'GAS_STATUS_CHANGE'
  | 'GAS_STATUS_CHANGED'
  | 'STATUS_CHANGED'
  | 'DEVICE_STATUS_CHANGE'
  | 'DEVICE_ONLINE'
  | 'DEVICE_OFFLINE'
  | 'SYSTEM_CONFIG'
  | (string & {});

export interface SystemSettings {
  warningThreshold: number;
  dangerThreshold: number;
  hysteresisMargin: number;
  adcMaxValue: number;
}

export interface SensorReading {
  id: string;
  deviceId: string;
  deviceCode: string;
  deviceName?: string;
  messageId?: string;
  rawValue: number;
  gasStatus: GasStatus;
  capturedAt: string;
  receivedAt?: string;
}

export interface DeviceStatusItem {
  deviceId: string;
  deviceCode: string;
  name: string;
  location: string;
  sensorType: string;
  status: DeviceConnectionStatus;
  last_seen_at: string;
  firmwareVersion?: string;
  isActive?: boolean;
  lastRawValue: number | null;
  lastGasStatus: GasStatus;
}

export interface SystemEvent {
  id: string;
  type: EventType;
  deviceId: string;
  deviceCode: string;
  deviceName?: string;
  previousStatus?: string | null;
  newStatus: string;
  rawValue?: number;
  message: string;
  severity: EventSeverity;
  createdAt: string;
}

export interface DashboardPayload {
  systemStatus: GasStatus;
  activeDevices: number;
  totalDevices: number;
  lastReading: SensorReading | null;
  recentEvents: SystemEvent[];
  thresholds: SystemSettings;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const DEFAULT_SETTINGS: SystemSettings = {
  warningThreshold: 300,
  dangerThreshold: 700,
  hysteresisMargin: 10,
  adcMaxValue: 1023,
};

const STATUS_RANK: Record<GasStatus, number> = {
  NORMAL: 0,
  WARNING: 1,
  DANGER: 2,
};

/**
 * Evaluates gas status from a raw ADC reading using hysteresis margin
 * to prevent rapid oscillation around threshold boundaries.
 */
export function evaluateGasStatusWithHysteresis(
  rawValue: number,
  prevStatus: GasStatus,
  settings: SystemSettings
): GasStatus {
  const { warningThreshold, dangerThreshold, hysteresisMargin } = settings;

  if (rawValue >= dangerThreshold) {
    return 'DANGER';
  }

  if (prevStatus === 'DANGER') {
    if (rawValue > dangerThreshold - hysteresisMargin) {
      return 'DANGER';
    }
    if (rawValue > warningThreshold - hysteresisMargin) {
      return 'WARNING';
    }
    return 'NORMAL';
  }

  if (rawValue >= warningThreshold) {
    return 'WARNING';
  }

  if (prevStatus === 'WARNING') {
    if (rawValue > warningThreshold - hysteresisMargin) {
      return 'WARNING';
    }
    return 'NORMAL';
  }

  return 'NORMAL';
}

/**
 * Computes overall system status from connected devices (or all devices if none online).
 */
export function computeOverallSystemStatus(devices: DeviceStatusItem[]): GasStatus {
  const onlineDevices = devices.filter((d) => d.status === 'ONLINE');
  const pool = onlineDevices.length > 0 ? onlineDevices : devices;

  let highest: GasStatus = 'NORMAL';
  for (const device of pool) {
    if (STATUS_RANK[device.lastGasStatus] > STATUS_RANK[highest]) {
      highest = device.lastGasStatus;
    }
  }
  return highest;
}

export function clampAdcValue(rawValue: number, adcMaxValue: number): number {
  if (!Number.isFinite(rawValue)) return 0;
  return Math.max(0, Math.min(Math.round(rawValue), adcMaxValue));
}

export function formatAdcPercentage(rawValue: number, adcMaxValue: number): number {
  if (adcMaxValue <= 0) return 0;
  return Math.max(0, Math.min(100, Number(((rawValue / adcMaxValue) * 100).toFixed(1))));
}

export function validateSettingsInput(
  input: Partial<SystemSettings>
): { ok: true; data: SystemSettings } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  const warningThreshold = Number(input.warningThreshold);
  const dangerThreshold = Number(input.dangerThreshold);
  const hysteresisMargin = Number(input.hysteresisMargin);
  const adcMaxValue = Number(input.adcMaxValue);

  if (!Number.isInteger(adcMaxValue) || adcMaxValue < 100 || adcMaxValue > 65535) {
    errors.adcMaxValue = 'Nilai maksimum ADC harus bilangan bulat antara 100 hingga 65535 (umumnya 1023 atau 4095).';
  }

  if (!Number.isInteger(warningThreshold) || warningThreshold <= 0) {
    errors.warningThreshold = 'Ambang batas peringatan harus bilangan bulat lebih dari 0.';
  } else if (Number.isInteger(adcMaxValue) && warningThreshold >= adcMaxValue) {
    errors.warningThreshold = 'Ambang batas peringatan harus lebih kecil dari nilai maksimum ADC.';
  }

  if (!Number.isInteger(dangerThreshold) || dangerThreshold <= 0) {
    errors.dangerThreshold = 'Ambang batas bahaya harus bilangan bulat lebih dari 0.';
  } else if (Number.isInteger(warningThreshold) && dangerThreshold <= warningThreshold) {
    errors.dangerThreshold = 'Ambang batas bahaya harus lebih besar dari ambang batas peringatan.';
  } else if (Number.isInteger(adcMaxValue) && dangerThreshold > adcMaxValue) {
    errors.dangerThreshold = 'Ambang batas bahaya tidak boleh melebihi nilai maksimum ADC.';
  }

  if (!Number.isInteger(hysteresisMargin) || hysteresisMargin < 0) {
    errors.hysteresisMargin = 'Margin hysteresis harus bilangan bulat >= 0.';
  } else if (Number.isInteger(warningThreshold) && hysteresisMargin >= warningThreshold) {
    errors.hysteresisMargin = 'Margin hysteresis harus lebih kecil dari ambang batas peringatan.';
  } else if (
    Number.isInteger(warningThreshold) &&
    Number.isInteger(dangerThreshold) &&
    dangerThreshold > warningThreshold &&
    hysteresisMargin >= dangerThreshold - warningThreshold
  ) {
    errors.hysteresisMargin = 'Margin hysteresis harus lebih kecil dari selisih ambang bahaya dan peringatan.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      warningThreshold,
      dangerThreshold,
      hysteresisMargin,
      adcMaxValue,
    },
  };
}

export function filterReadingsByQuery(
  readings: SensorReading[],
  options: { from?: string; to?: string; deviceId?: string; deviceCode?: string }
): SensorReading[] {
  const fromTime = options.from ? Date.parse(options.from) : NaN;
  const toTime = options.to ? Date.parse(options.to) : NaN;
  const deviceFilter = options.deviceId && options.deviceId !== 'ALL' ? options.deviceId : null;
  const deviceCodeFilter = options.deviceCode && options.deviceCode !== 'ALL' ? options.deviceCode : null;

  return readings.filter((r) => {
    if (deviceFilter && r.deviceId !== deviceFilter) {
      return false;
    }
    if (deviceCodeFilter && r.deviceCode !== deviceCodeFilter) {
      return false;
    }
    const ts = Date.parse(r.capturedAt);
    if (!Number.isNaN(fromTime) && ts < fromTime) {
      return false;
    }
    if (!Number.isNaN(toTime) && ts > toTime) {
      return false;
    }
    return true;
  });
}

export function paginateItems<T>(items: T[], rawPage = 1, rawLimit = 10): PaginatedResult<T> {
  const limit = Math.max(1, Math.min(100, Math.floor(Number(rawLimit) || 10)));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.max(1, Math.min(totalPages, Math.floor(Number(rawPage) || 1)));
  const start = (page - 1) * limit;

  return {
    items: items.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages,
  };
}
