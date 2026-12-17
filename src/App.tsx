import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Cpu,
  History,
  LayoutDashboard,
  Radio,
  Settings,
} from 'lucide-react';
import { DashboardView, type NavTab } from './components/DashboardView';
import { DevicesView } from './components/DevicesView';
import { EventsView } from './components/EventsView';
import { GasAlertToast, type ActiveAlertItem } from './components/GasAlertToast';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import {
  useDashboardSocket,
  type DeviceStatusUpdatePayload,
} from './hooks/useDashboardSocket';
import { fetchDashboard, fetchDevicesStatus, fetchSensorHistory } from './lib/api';
import {
  DEFAULT_SETTINGS,
  type DashboardPayload,
  type DeviceConnectionStatus,
  type GasStatus,
  type SensorReading,
  type SystemEvent,
  type SystemSettings,
} from './shared/telemetry';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  mobileLabel: string;
  title: string;
  Icon: typeof LayoutDashboard;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    mobileLabel: 'Beranda',
    title: 'Dashboard Utama',
    Icon: LayoutDashboard,
  },
  {
    id: 'history',
    label: 'Histori Telemetri',
    mobileLabel: 'Histori',
    title: 'Histori Telemetri Sensor',
    Icon: History,
  },
  {
    id: 'devices',
    label: 'Status Perangkat',
    mobileLabel: 'Perangkat',
    title: 'Daftar & Status Perangkat',
    Icon: Cpu,
  },
  {
    id: 'events',
    label: 'Log Kejadian',
    mobileLabel: 'Kejadian',
    title: 'Log Audit & Peringatan',
    Icon: Bell,
  },
  {
    id: 'settings',
    label: 'Pengaturan',
    mobileLabel: 'Atur',
    title: 'Konfigurasi Sistem',
    Icon: Settings,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [liveHistory, setLiveHistory] = useState<SensorReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Latest real-time Socket.IO events forwarded to child tabs
  const [latestLiveReading, setLatestLiveReading] = useState<SensorReading | null>(null);
  const [latestDeviceUpdate, setLatestDeviceUpdate] = useState<DeviceStatusUpdatePayload | null>(null);
  const [latestLiveEvent, setLatestLiveEvent] = useState<SystemEvent | null>(null);
  const deviceStatesRef = useRef<Record<string, DeviceConnectionStatus>>({});
  const [alerts, setAlerts] = useState<ActiveAlertItem[]>([]);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, histRes, devRes] = await Promise.all([
        fetchDashboard(),
        fetchSensorHistory({ page: 1, limit: 20 }),
        fetchDevicesStatus().catch(() => null),
      ]);
      setDashboard({
        ...dashRes,
        thresholds: dashRes.thresholds || DEFAULT_SETTINGS,
      });
      setLiveHistory(histRes.items);
      if (devRes) {
        const nextMap: Record<string, DeviceConnectionStatus> = {};
        for (const d of devRes.devices) {
          nextMap[d.deviceCode || d.deviceId] = d.status;
        }
        deviceStatesRef.current = nextMap;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  const handleDismissAlert = useCallback((toastId: string) => {
    setAlerts((prev) => prev.filter((a) => a.toastId !== toastId));
  }, []);

  const { connected } = useDashboardSocket({
    onSensorUpdate: (reading: SensorReading) => {
      setLatestLiveReading(reading);
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              systemStatus: reading.gasStatus,
              lastReading: reading,
            }
          : prev
      );
      setLiveHistory((prev) => {
        if (prev.some((r) => r.id === reading.id)) return prev;
        return [reading, ...prev].slice(0, 24);
      });
    },
    onDeviceStatus: (payload: DeviceStatusUpdatePayload) => {
      setLatestDeviceUpdate(payload);
      const key = payload.deviceCode || payload.deviceId;
      const next = { ...deviceStatesRef.current, [key]: payload.connectionStatus };
      deviceStatesRef.current = next;
      const entries = Object.values(next);
      const onlineCount = entries.filter((s) => s === 'ONLINE').length;
      const totalCount = entries.length;
      setDashboard((dash) =>
        dash
          ? {
              ...dash,
              activeDevices: onlineCount,
              totalDevices: Math.max(dash.totalDevices, totalCount),
            }
          : dash
      );
    },
    onEventNew: (event: SystemEvent) => {
      setLatestLiveEvent(event);
      setDashboard((prev) => {
        if (!prev) return prev;
        if (prev.recentEvents.some((e) => e.id === event.id)) return prev;
        return {
          ...prev,
          recentEvents: [event, ...prev.recentEvents].slice(0, 8),
        };
      });

      const isGasTransition =
        (event.type === 'STATUS_CHANGED' ||
          event.type === 'GAS_STATUS_CHANGED' ||
          event.type === 'GAS_STATUS_CHANGE') &&
        event.previousStatus &&
        event.newStatus;

      if (isGasTransition) {
        const toastId = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const alertItem: ActiveAlertItem = {
          toastId,
          deviceId: event.deviceId,
          deviceCode: event.deviceCode,
          previousStatus: event.previousStatus as GasStatus,
          newStatus: event.newStatus as GasStatus,
          rawValue: event.rawValue,
          capturedAt: event.createdAt,
          message: event.message,
        };
        setAlerts((prev) => [alertItem, ...prev].slice(0, 3));
        window.setTimeout(() => {
          setAlerts((prev) => prev.filter((a) => a.toastId !== toastId));
        }, 9000);
      }
    },
  });

  const handleSettingsUpdated = useCallback((settings: SystemSettings) => {
    setDashboard((prev) => (prev ? { ...prev, thresholds: settings } : prev));
  }, []);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex megamendung-backdrop text-[#1E2B26]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white/95 backdrop-blur-md border-r border-[#185E45]/12 z-30">
        <div className="h-[70px] px-6 flex items-center border-b border-[#185E45]/12">
          <a
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('dashboard');
            }}
            className="flex items-center gap-2.5 text-[#359B8E] whitespace-nowrap"
          >
            <img
              src="/assets/mevara-logo.svg"
              alt="Mevara — Safety for Every Space"
              className="h-auto w-[190px] shrink-0"
            />
          </a>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Navigasi Utama Desktop">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#185E45] text-white shadow-xs'
                    : 'text-[#43564E] hover:bg-[#EBF3EE] hover:text-[#185E45]'
                }`}
              >
                <Icon size={17} aria-hidden="true" className="shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Live Socket.IO Connection Telemetry Indicator */}
        <div className="p-4 border-t border-[#185E45]/12">
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#EBF3EE] border border-[#185E45]/12 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  connected ? 'bg-[#2E8E53] animate-pulse' : 'bg-rose-600'
                }`}
                aria-hidden="true"
              />
              <span className="font-mono text-[#185E45] truncate">
                {connected ? 'Live · /dashboard' : 'Menghubungkan...'}
              </span>
            </div>
            <Radio size={14} className="text-[#359B5E] shrink-0" aria-hidden="true" />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Desktop Top Header (Forest Jade Megamendung Banner) */}
        <header className="hidden lg:flex h-[62px] px-8 items-center justify-between gap-8 megamendung-jade text-white border-b border-[#144D38] sticky top-0 z-20">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src="/assets/mevara-mark.svg"
              alt=""
              className="h-8 w-8 shrink-0"
            />
            <h1 className="text-lg font-semibold text-white truncate">
              {currentNav.title}
            </h1>
          </div>
        </header>

        {/* Mobile Compact Top Bar (52px height, Forest Jade Megamendung) */}
        <header className="lg:hidden sticky top-0 z-20 h-[52px] px-4 megamendung-jade text-white border-b border-[#144D38] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/assets/mevara-mark.svg"
              alt=""
              className="h-7 w-7 shrink-0"
            />
            <span className="text-sm font-bold text-white truncate">
              {currentNav.title}
            </span>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10">
          {activeTab === 'dashboard' && (
            <DashboardView
              dashboard={dashboard}
              liveHistory={liveHistory}
              loading={loading}
              error={error}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              latestLiveReading={latestLiveReading}
              thresholds={dashboard?.thresholds ?? DEFAULT_SETTINGS}
            />
          )}

          {activeTab === 'devices' && (
            <DevicesView
              liveDeviceUpdate={latestDeviceUpdate}
              liveReading={latestLiveReading}
            />
          )}

          {activeTab === 'events' && (
            <EventsView latestLiveEvent={latestLiveEvent} />
          )}

          {activeTab === 'settings' && (
            <SettingsView onSettingsUpdated={handleSettingsUpdated} />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (64px height -> combined with 52px top = 116px <= 15% of 844px) */}
      <nav
        aria-label="Navigasi Utama Mobile"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-[#185E45]/12 grid grid-cols-5 items-center px-1"
      >
        {NAV_ITEMS.map(({ id, mobileLabel, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                active ? 'text-[#185E45] font-semibold' : 'text-[#5A6D65] hover:text-[#185E45]'
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
              <span className="text-[10px] leading-tight whitespace-nowrap">
                {mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Real-time gas:status-change Alert Popups */}
      <GasAlertToast alerts={alerts} onDismiss={handleDismissAlert} />
    </div>
  );
}
