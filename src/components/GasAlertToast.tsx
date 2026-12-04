import { AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import type { GasStatusChangePayload } from '../hooks/useDashboardSocket';
import { formatTimeId } from '../lib/api';

export interface ActiveAlertItem extends GasStatusChangePayload {
  toastId: string;
}

interface GasAlertToastProps {
  alerts: ActiveAlertItem[];
  onDismiss: (toastId: string) => void;
}

export function GasAlertToast({ alerts, onDismiss }: GasAlertToastProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="assertive"
      className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {alerts.map((alert) => {
        const isDanger = alert.newStatus === 'DANGER';
        const isWarning = alert.newStatus === 'WARNING';

        const containerStyle = isDanger
          ? 'bg-rose-950 text-white border-rose-500'
          : isWarning
            ? 'bg-amber-950 text-amber-50 border-amber-500'
            : 'bg-slate-900 text-slate-50 border-emerald-500';

        const Icon = isDanger ? ShieldAlert : isWarning ? AlertTriangle : CheckCircle2;

        return (
          <div
            key={alert.toastId}
            role="alert"
            className={`pointer-events-auto rounded-xl border p-4 shadow-xl transition-transform ${containerStyle}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-mono uppercase tracking-wider opacity-85">
                    Perubahan Status Gas · {formatTimeId(alert.capturedAt)}
                  </p>
                  <p className="mt-1 text-sm font-semibold">
                    {alert.deviceCode || alert.deviceId}: {alert.previousStatus} → {alert.newStatus}
                  </p>
                  <p className="mt-1 text-xs opacity-90">{alert.message}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(alert.toastId)}
                aria-label="Tutup notifikasi peringatan"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors shrink-0"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
