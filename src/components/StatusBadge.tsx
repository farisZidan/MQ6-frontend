import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DeviceConnectionStatus,
  EventSeverity,
  GasStatus,
} from '../shared/telemetry';

interface GasStatusBadgeProps {
  status: GasStatus;
  size?: 'sm' | 'md' | 'lg';
}

export function GasStatusBadge({ status, size = 'md' }: GasStatusBadgeProps) {
  const styles: Record<
    GasStatus,
    { bg: string; text: string; border: string; label: string; Icon: typeof CheckCircle2 }
  > = {
    NORMAL: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-800',
      border: 'border-emerald-200',
      label: 'NORMAL',
      Icon: CheckCircle2,
    },
    WARNING: {
      bg: 'bg-amber-50',
      text: 'text-amber-800',
      border: 'border-amber-300',
      label: 'WARNING',
      Icon: AlertTriangle,
    },
    DANGER: {
      bg: 'bg-rose-50',
      text: 'text-rose-800',
      border: 'border-rose-300',
      label: 'DANGER',
      Icon: ShieldAlert,
    },
  };

  const normalizedStatus = (status && styles[status] ? status : 'NORMAL') as GasStatus;
  const { bg, text, border, label, Icon } = styles[normalizedStatus] || styles.NORMAL;
  const sizeClass =
    size === 'lg'
      ? 'px-3.5 py-1.5 text-sm gap-2 font-semibold'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[11px] gap-1 font-semibold'
        : 'px-2.5 py-1 text-xs gap-1.5 font-semibold';

  const iconSize = size === 'lg' ? 16 : size === 'sm' ? 12 : 14;

  return (
    <span
      className={`inline-flex items-center rounded-md border ${bg} ${text} ${border} ${sizeClass} tracking-wide whitespace-nowrap shrink-0`}
    >
      <Icon size={iconSize} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function DeviceStatusBadge({ status }: { status: DeviceConnectionStatus }) {
  const isOnline = status === 'ONLINE';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold tracking-wide whitespace-nowrap shrink-0 ${
        isOnline
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-slate-100 text-slate-700 border-slate-300'
      }`}
    >
      {isOnline ? <Wifi size={13} aria-hidden="true" /> : <WifiOff size={13} aria-hidden="true" />}
      <span>{status}</span>
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: EventSeverity }) {
  if (severity === 'DANGER') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-rose-50 text-rose-800 border-rose-200 text-xs font-semibold whitespace-nowrap shrink-0">
        <ShieldAlert size={12} aria-hidden="true" />
        <span>DANGER</span>
      </span>
    );
  }
  if (severity === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200 text-xs font-semibold whitespace-nowrap shrink-0">
        <AlertTriangle size={12} aria-hidden="true" />
        <span>WARNING</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-sky-50 text-sky-800 border-sky-200 text-xs font-semibold whitespace-nowrap shrink-0">
      <Info size={12} aria-hidden="true" />
      <span>INFO</span>
    </span>
  );
}
