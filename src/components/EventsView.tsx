import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fetchDevicesStatus, fetchEvents, formatDateTimeId } from '../lib/api';
import type { SystemEvent } from '../shared/telemetry';
import { SeverityBadge } from './StatusBadge';

interface EventsViewProps {
  latestLiveEvent: SystemEvent | null;
}

export function EventsView({ latestLiveEvent }: EventsViewProps) {
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [deviceCode, setDeviceCode] = useState<string>('ALL');
  const [devices, setDevices] = useState<string[]>([]);
  const [severity, setSeverity] = useState<string>('ALL');
  const [events, setEvents] = useState<SystemEvent[]>([]);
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
        // Ignore device list error; events list still works
      });
    return () => {
      active = false;
    };
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchEvents({ page, limit, deviceCode });
      setEvents(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      const eventCodes = res.items.map((e) => e.deviceCode).filter(Boolean);
      if (eventCodes.length > 0) {
        setDevices((prev) => Array.from(new Set([...prev, ...eventCodes])));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat log kejadian.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, deviceCode]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  // Append incoming Socket.IO event:new live on page 1
  useEffect(() => {
    if (!latestLiveEvent || page !== 1) return;
    if (deviceCode !== 'ALL' && latestLiveEvent.deviceCode !== deviceCode) return;

    setEvents((prev) => {
      if (prev.some((e) => e.id === latestLiveEvent.id)) return prev;
      return [latestLiveEvent, ...prev].slice(0, limit);
    });
    setTotal((prev) => prev + 1);
  }, [latestLiveEvent, page, deviceCode, limit]);

  const visibleEvents =
    severity === 'ALL' ? events : events.filter((e) => e.severity === severity);

  const filterTabs = [
    { key: 'ALL', label: 'Semua' },
    { key: 'DANGER', label: 'Danger' },
    { key: 'WARNING', label: 'Warning' },
    { key: 'INFO', label: 'Info' },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#186A50]">
            Log Audit Kejadian & Peringatan (GET /api/v1/events)
          </h2>
          <p className="text-xs text-[#5A6D65] font-mono mt-0.5">
            Total {total} kejadian · Halaman {page} dari {totalPages}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter perangkat berdasarkan deviceCode"
            value={deviceCode}
            onChange={(e) => {
              setDeviceCode(e.target.value);
              setPage(1);
            }}
            className="min-h-[40px] px-3 rounded-xl border border-[#185E45]/20 bg-white text-xs font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
          >
            <option value="ALL">Semua Perangkat</option>
            {devices.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#EBF3EE] border border-[#185E45]/10 rounded-xl" role="group" aria-label="Filter level kejadian halaman aktif">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSeverity(tab.key)}
                className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  severity === tab.key
                    ? 'bg-[#185E45] text-white shadow-xs'
                    : 'text-[#43564E] hover:text-[#185E45]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Audit Table / Mobile List */}
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl shadow-xs overflow-hidden">
        {error && (
          <div role="alert" className="p-4 bg-rose-50 border-b border-rose-200 text-sm text-rose-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-10 bg-[#EBF3EE] rounded animate-pulse" />
            ))}
          </div>
        ) : visibleEvents.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5A6D65]">
            Tidak ada log kejadian untuk filter yang dipilih.
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#185E45]/12 bg-[#EBF3EE] text-xs font-semibold text-[#186A50]">
                    <th className="py-3 px-5">Waktu</th>
                    <th className="py-3 px-4">Perangkat</th>
                    <th className="py-3 px-4">Tipe</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Transisi</th>
                    <th className="py-3 px-5">Pesan Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#185E45]/10 text-sm">
                  {visibleEvents.map((evt) => (
                    <tr key={evt.id} className="hover:bg-[#EBF3EE]/55 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-[#5A6D65] whitespace-nowrap">
                        {formatDateTimeId(evt.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#1E2B26] whitespace-nowrap">
                        {evt.deviceCode || evt.deviceId}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#5A6D65] whitespace-nowrap">
                        {evt.type}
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

            <div className="md:hidden divide-y divide-[#185E45]/10">
              {visibleEvents.map((evt) => (
                <div key={evt.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1E2B26]">
                      {evt.deviceCode || evt.deviceId}
                    </span>
                    <SeverityBadge severity={evt.severity} />
                  </div>
                  <p className="text-sm text-[#233830]">{evt.message}</p>
                  <div className="flex items-center justify-between text-xs font-mono text-[#5A6D65] pt-0.5">
                    <span>
                      {evt.previousStatus ? `${evt.previousStatus} → ${evt.newStatus}` : evt.newStatus}
                    </span>
                    <span>{formatDateTimeId(evt.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Pagination */}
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
