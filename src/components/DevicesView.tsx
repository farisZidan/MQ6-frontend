import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { DeviceStatusUpdatePayload } from '../hooks/useDashboardSocket';
import {
  fetchDevicesStatus,
  formatDateTimeId,
  formatRelativeTimeId,
} from '../lib/api';
import type { DeviceStatusItem, SensorReading } from '../shared/telemetry';
import { DeviceStatusBadge, GasStatusBadge } from './StatusBadge';

interface DevicesViewProps {
  liveDeviceUpdate: DeviceStatusUpdatePayload | null;
  liveReading: SensorReading | null;
}

export function DevicesView({ liveDeviceUpdate, liveReading }: DevicesViewProps) {
  const [devices, setDevices] = useState<DeviceStatusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDevicesStatus();
      setDevices(res.devices);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar perangkat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  // Apply real-time Socket.IO device:status updates ({ deviceId, deviceCode, connectionStatus, lastSeenAt })
  useEffect(() => {
    if (!liveDeviceUpdate) return;
    setDevices((prev) => {
      const idx = prev.findIndex(
        (d) =>
          (liveDeviceUpdate.deviceId && d.deviceId === liveDeviceUpdate.deviceId) ||
          (liveDeviceUpdate.deviceCode && d.deviceCode === liveDeviceUpdate.deviceCode)
      );
      if (idx === -1) {
        return [
          ...prev,
          {
            deviceId: liveDeviceUpdate.deviceId || liveDeviceUpdate.deviceCode,
            deviceCode: liveDeviceUpdate.deviceCode || liveDeviceUpdate.deviceId,
            name: liveDeviceUpdate.deviceCode || liveDeviceUpdate.deviceId,
            location: '-',
            sensorType: 'MQ-6',
            status: liveDeviceUpdate.connectionStatus,
            last_seen_at: liveDeviceUpdate.lastSeenAt,
            lastRawValue: null,
            lastGasStatus: 'NORMAL',
          },
        ];
      }
      return prev.map((d, i) =>
        i === idx
          ? {
              ...d,
              status: liveDeviceUpdate.connectionStatus,
              last_seen_at: liveDeviceUpdate.lastSeenAt,
            }
          : d
      );
    });
  }, [liveDeviceUpdate]);

  // Apply real-time Socket.IO sensor:update readings to matching device card
  useEffect(() => {
    if (!liveReading) return;
    setDevices((prev) =>
      prev.map((d) =>
        (liveReading.deviceId && d.deviceId === liveReading.deviceId) ||
        (liveReading.deviceCode && d.deviceCode === liveReading.deviceCode)
          ? {
              ...d,
              status: 'ONLINE',
              last_seen_at: liveReading.capturedAt,
              lastRawValue: liveReading.rawValue,
              lastGasStatus: liveReading.gasStatus,
            }
          : d
      )
    );
  }, [liveReading]);

  const onlineCount = devices.filter((d) => d.status === 'ONLINE').length;

  return (
    <div className="space-y-5">
      {/* Header Summary Bar */}
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#186A50]">
            Status Koneksi Perangkat Sensor (GET /api/v1/devices/status)
          </h2>
          <p className="text-xs text-[#5A6D65] mt-0.5 font-mono">
            {onlineCount} ONLINE · {devices.length - onlineCount} OFFLINE · Total {devices.length} node
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDevices()}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#185E45]/20 bg-[#EBF3EE] hover:bg-[#DCE9E1] text-xs font-semibold text-[#185E45] inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Muat Ulang</span>
        </button>
      </section>

      {error && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading && devices.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 bg-white/90 border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {devices.map((device) => {
            return (
              <article
                key={device.deviceId || device.deviceCode}
                className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#186A50] truncate">
                      {device.name}
                    </h3>
                    <p className="text-xs font-mono text-[#5A6D65] mt-0.5">
                      {device.deviceCode || device.deviceId} · {device.sensorType}
                    </p>
                  </div>
                  <DeviceStatusBadge status={device.status} />
                </div>

                <div className="text-xs text-[#233830] space-y-2 rounded-xl bg-[#EBF3EE]/70 border border-[#185E45]/10 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5A6D65]">Firmware</span>
                    <span className="font-mono font-medium text-[#1E2B26] text-right">
                      {device.firmwareVersion ? `v${device.firmwareVersion}` : '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5A6D65]">Terakhir Aktif (lastSeenAt)</span>
                    <span className="font-mono text-[#1E2B26] text-right" title={formatDateTimeId(device.last_seen_at)}>
                      {formatRelativeTimeId(device.last_seen_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#5A6D65]">Pembacaan Terakhir</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#1E2B26]">
                        {device.lastRawValue !== null ? `${device.lastRawValue} ADC` : '-'}
                      </span>
                      <GasStatusBadge status={device.lastGasStatus} size="sm" />
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#185E45]/10 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-[#5A6D65]">
                    {formatDateTimeId(device.last_seen_at)}
                  </span>
                  <span className="text-[11px] font-mono text-[#186A50] font-semibold">
                    {device.isActive === false ? 'Nonaktif' : 'Terdaftar'}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
