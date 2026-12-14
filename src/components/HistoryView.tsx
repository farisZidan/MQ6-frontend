import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { fetchDevicesStatus, fetchSensorHistory, formatDateTimeId } from '../lib/api';
import { DEFAULT_SETTINGS, type SensorReading, type SystemSettings } from '../shared/telemetry';
import { GasStatusBadge } from './StatusBadge';
import { TelemetryChart } from './TelemetryChart';

interface HistoryViewProps {
  latestLiveReading: SensorReading | null;
  thresholds?: SystemSettings;
}

export function HistoryView({
  latestLiveReading,
  thresholds = DEFAULT_SETTINGS,
}: HistoryViewProps) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [deviceCode, setDeviceCode] = useState('ALL');

  const [readings, setReadings] = useState<SensorReading[]>([]);
  const [devices, setDevices] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchDevicesStatus()
      .then((res) => {
        if (!active) return;
        const codes = res.devices.map((d) => d.deviceCode).filter(Boolean);
        setDevices((prev) => Array.from(new Set([...prev, ...codes])));
      })
      .catch(() => {
        // Fallback: devices list will still populate from fetched readings
      });
    return () => {
      active = false;
    };
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const fromIso = from ? new Date(from).toISOString() : undefined;
      const toIso = to ? new Date(to).toISOString() : undefined;
      if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) {
        setError('Rentang waktu tidak valid: waktu awal tidak boleh melebihi waktu akhir.');
        setLoading(false);
        return;
      }
      const res = await fetchSensorHistory({
        page,
        limit,
        from: fromIso,
        to: toIso,
        deviceCode,
      });
      setReadings(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      const readingCodes = res.items.map((r) => r.deviceCode).filter(Boolean);
      if (readingCodes.length > 0) {
        setDevices((prev) => Array.from(new Set([...prev, ...readingCodes])));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat histori telemetri.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, from, to, deviceCode]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Append incoming live reading on page 1 when no upper bound filter is set
  useEffect(() => {
    if (!latestLiveReading || page !== 1 || to) return;
    if (deviceCode !== 'ALL' && latestLiveReading.deviceCode !== deviceCode) return;

    setReadings((prev) => {
      if (prev.some((r) => r.id === latestLiveReading.id)) return prev;
      return [latestLiveReading, ...prev].slice(0, limit);
    });
    setTotal((prev) => prev + 1);
  }, [latestLiveReading, page, to, deviceCode, limit]);

  function handleResetFilters() {
    setFrom('');
    setTo('');
    setDeviceCode('ALL');
    setPage(1);
  }

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="hist-device" className="block text-xs font-semibold text-[#186A50] mb-1.5">
              Perangkat (deviceCode)
            </label>
            <select
              id="hist-device"
              value={deviceCode}
              onChange={(e) => {
                setDeviceCode(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
            >
              <option value="ALL">Semua Perangkat</option>
              {devices.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="hist-from" className="block text-xs font-semibold text-[#186A50] mb-1.5">
              Dari Waktu (from)
            </label>
            <input
              id="hist-from"
              type="datetime-local"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
            />
          </div>

          <div>
            <label htmlFor="hist-to" className="block text-xs font-semibold text-[#186A50] mb-1.5">
              Sampai Waktu (to)
            </label>
            <input
              id="hist-to"
              type="datetime-local"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
            />
          </div>

          <div>
            <label htmlFor="hist-limit" className="block text-xs font-semibold text-[#186A50] mb-1.5">
              Data per Halaman (limit)
            </label>
            <select
              id="hist-limit"
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
            >
              <option value={10}>10 baris</option>
              <option value={15}>15 baris</option>
              <option value={25}>25 baris</option>
              <option value={50}>50 baris</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-[#185E45]/20 bg-[#EBF3EE] hover:bg-[#DCE9E1] text-sm font-semibold text-[#185E45] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <RotateCcw size={15} />
            <span>Reset Filter</span>
          </button>
        </div>
      </section>

      {/* Trend Chart */}
      <TelemetryChart
        readings={readings}
        thresholds={thresholds}
        height={240}
        title="Grafik Tren Histori Telemetri (Halaman Aktif)"
      />

      {/* History Data Table + Mobile Rows */}
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#185E45]/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#186A50]">
              Tabel Data Sensor (GET /api/v1/sensors/history)
            </h2>
            <p className="text-xs text-[#5A6D65] font-mono mt-0.5">
              Total {total} rekaman · Halaman {page} dari {totalPages}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-5 text-sm text-rose-700 bg-rose-50 border-b border-rose-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-10 bg-[#EBF3EE] rounded animate-pulse" />
            ))}
          </div>
        ) : readings.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A6D65]">
            Tidak ada data sensor yang sesuai dengan filter rentang waktu.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#185E45]/12 bg-[#EBF3EE] text-xs font-semibold text-[#186A50]">
                    <th className="py-3 px-5">Waktu Pengambilan (capturedAt)</th>
                    <th className="py-3 px-4">Kode Perangkat (device Code)</th>
                    <th className="py-3 px-4 text-right">Nilai ADC (rawValue)</th>
                    <th className="py-3 px-5">Status Gas (gasStatus)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#185E45]/10 text-sm">
                  {readings.map((r) => (
                    <tr key={r.id} className="hover:bg-[#EBF3EE]/55 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-[#5A6D65]">
                        {formatDateTimeId(r.capturedAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1E2B26]">
                        {r.deviceCode || r.deviceId}
                      </td>
                      <td className="py-3 px-4 font-mono text-sm font-semibold text-[#1E2B26] text-right">
                        {r.rawValue}
                      </td>
                      <td className="py-3 px-5">
                        <GasStatusBadge status={r.gasStatus} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[#185E45]/10">
              {readings.map((r) => (
                <div key={r.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#1E2B26]">{r.deviceCode || r.deviceId}</p>
                    <p className="font-mono text-xs text-[#5A6D65] mt-0.5">
                      {formatDateTimeId(r.capturedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base font-bold text-[#1E2B26]">
                      {r.rawValue}
                    </span>
                    <GasStatusBadge status={r.gasStatus} size="sm" />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination Bar */}
        <div className="px-5 py-3.5 border-t border-[#185E45]/12 flex items-center justify-between gap-3 bg-[#EBF3EE]/70">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#185E45]/20 bg-white text-xs font-semibold text-[#185E45] hover:bg-[#DCE9E1] disabled:opacity-45 inline-flex items-center gap-1.5 transition-colors"
          >
            <ChevronLeft size={15} />
            <span>Sebelumnya</span>
          </button>

          <span className="text-xs font-mono text-[#186A50] font-medium">
            Hal {page} / {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#185E45]/20 bg-white text-xs font-semibold text-[#185E45] hover:bg-[#DCE9E1] disabled:opacity-45 inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Berikutnya</span>
            <ChevronRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
