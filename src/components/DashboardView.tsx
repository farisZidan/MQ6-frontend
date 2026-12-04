import { ArrowRight, Cpu, Gauge, Sliders } from 'lucide-react';
import type { DashboardPayload, SensorReading } from '../shared/telemetry';
import { formatDateTimeId, formatRelativeTimeId } from '../lib/api';
import { LiveGauge } from './LiveGauge';
import { GasStatusBadge, SeverityBadge } from './StatusBadge';
import { TelemetryChart } from './TelemetryChart';

export type NavTab = 'dashboard' | 'history' | 'devices' | 'events' | 'settings';

interface DashboardViewProps {
  dashboard: DashboardPayload | null;
  liveHistory: SensorReading[];
  loading: boolean;
  error: string | null;
  onNavigate: (tab: NavTab) => void;
}

export function DashboardView({
  dashboard,
  liveHistory,
  loading,
  error,
  onNavigate,
}: DashboardViewProps) {
  if (loading && !dashboard) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 bg-white/90 border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 bg-white/90 border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-rose-900">
        <h2 className="text-base font-semibold">Gagal Memuat Dashboard</h2>
        <p className="mt-1 text-sm">{error}</p>
      </div>
    );
  }

  if (!dashboard) return null;

  const thresholds = dashboard.thresholds || {
    warningThreshold: 300,
    dangerThreshold: 700,
    hysteresisMargin: 10,
    adcMaxValue: 1023,
  };
  const recentEvents = dashboard.recentEvents || [];

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* System Status Card */}
        <div className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#186A50]">
              Status Sistem Keseluruhan (systemStatus)
            </span>
            <Gauge size={16} className="text-[#359B5E] shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <GasStatusBadge status={dashboard.systemStatus} size="lg" />
            <span className="text-xs text-[#43564E] text-right">
              {dashboard.systemStatus === 'NORMAL'
                ? 'Semua zona aman'
                : dashboard.systemStatus === 'WARNING'
                  ? 'Perlu pemantauan'
                  : 'Tindakan segera diperlukan'}
            </span>
          </div>
        </div>

        {/* Active Devices Card */}
        <div className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#186A50]">
              Perangkat Aktif (activeDevices)
            </span>
            <Cpu size={16} className="text-[#359B5E] shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span
                data-testid="active-devices-count"
                className="text-3xl font-bold font-mono text-[#1E2B26]"
              >
                {dashboard.activeDevices}
              </span>
              <span className="text-sm font-mono text-[#5A6D65]">
                / {dashboard.totalDevices} terhubung
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('devices')}
              className="min-h-[40px] px-2.5 text-xs font-semibold text-[#186A50] hover:text-[#144D38] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Lihat Perangkat</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {/* Thresholds Summary Card */}
        <div className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-3 sm:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#186A50]">
              Parameter Ambang Batas Aktif
            </span>
            <Sliders size={16} className="text-[#359B5E] shrink-0" aria-hidden="true" />
          </div>
          <div className="text-xs font-mono text-[#233830] space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <span>
                Warn: <strong className="text-sm text-amber-700">{dashboard.thresholds?.warningThreshold}</strong>
              </span>
              <span className="text-[#185E45]/25">·</span>
              <span>
                Danger: <strong className="text-sm text-rose-700">{dashboard.thresholds?.dangerThreshold}</strong>
              </span>
            </div>
            <div className="text-[#5A6D65]">
              Hysteresis: {dashboard.thresholds?.hysteresisMargin} · ADC Max: {dashboard.thresholds?.adcMaxValue}
            </div>
          </div>
        </div>
      </div>

      {/* Focal Split: Last Reading Card + Live Trend Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 flex flex-col">
          <LiveGauge reading={dashboard.lastReading} thresholds={thresholds} />
        </div>
        <div className="lg:col-span-7 flex flex-col">
          <TelemetryChart
            readings={liveHistory}
            thresholds={thresholds}
            height={230}
            title="Tren Real-Time Pembacaan Sensor (Live)"
          />
        </div>
      </div>

      {/* Recent Events Feed */}
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#185E45]/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#186A50]">
              Feed Event Terbaru (recentEvents)
            </h2>
            <p className="text-xs text-[#5A6D65] mt-0.5">
              Transisi status gas dan perubahan konektivitas perangkat secara real-time.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#186A50] hover:text-[#144D38] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <span>Semua Log Audit</span>
            <ArrowRight size={14} />
          </button>
        </div>

        {recentEvents.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A6D65]">
            Belum ada event transisi status tercatat.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#185E45]/12 bg-[#EBF3EE] text-xs font-semibold text-[#186A50]">
                    <th className="py-3 px-5">Waktu</th>
                    <th className="py-3 px-4">Perangkat</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Transisi</th>
                    <th className="py-3 px-5">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#185E45]/10 text-sm">
                  {recentEvents.map((evt) => (
                    <tr key={evt.id} className="hover:bg-[#EBF3EE]/55 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-[#5A6D65] whitespace-nowrap">
                        {formatDateTimeId(evt.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1E2B26] whitespace-nowrap">
                        {evt.deviceCode || evt.deviceId}
                      </td>
                      <td className="py-3 px-4">
                        <SeverityBadge severity={evt.severity} />
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#233830] whitespace-nowrap">
                        {evt.previousStatus ? `${evt.previousStatus} → ${evt.newStatus}` : evt.newStatus}
                      </td>
                      <td className="py-3 px-5 text-[#233830] text-xs sm:text-sm">
                        {evt.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Feed */}
            <div className="md:hidden divide-y divide-[#185E45]/10">
              {recentEvents.map((evt) => (
                <div key={evt.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1E2B26]">
                      {evt.deviceCode || evt.deviceId}
                    </span>
                    <SeverityBadge severity={evt.severity} />
                  </div>
                  <p className="text-sm text-[#233830] leading-snug">{evt.message}</p>
                  <div className="flex items-center justify-between text-xs text-[#5A6D65] font-mono pt-0.5">
                    <span>
                      {evt.previousStatus ? `${evt.previousStatus} → ${evt.newStatus}` : evt.newStatus}
                    </span>
                    <span>{formatRelativeTimeId(evt.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
