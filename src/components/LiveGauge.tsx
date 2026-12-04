import { formatAdcPercentage, type SensorReading, type SystemSettings } from '../shared/telemetry';
import { formatDateTimeId } from '../lib/api';
import { GasStatusBadge } from './StatusBadge';

interface LiveGaugeProps {
  reading: SensorReading | null;
  thresholds: SystemSettings;
}

export function LiveGauge({ reading, thresholds }: LiveGaugeProps) {
  if (!reading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500">
        Menunggu data pembacaan sensor pertama...
      </div>
    );
  }

  const pct = formatAdcPercentage(reading.rawValue, thresholds.adcMaxValue);
  const warnPct = formatAdcPercentage(thresholds.warningThreshold, thresholds.adcMaxValue);
  const dangerPct = formatAdcPercentage(thresholds.dangerThreshold, thresholds.adcMaxValue);

  const barColor =
    reading.gasStatus === 'DANGER'
      ? 'bg-rose-400'
      : reading.gasStatus === 'WARNING'
        ? 'bg-amber-400'
        : 'bg-[#5CE092]';

  return (
    <section
      aria-label="Kartu Pembacaan Terakhir"
      className="h-full flex flex-col justify-between megamendung-jade text-white rounded-2xl p-5 sm:p-6 border border-[#144D38] shadow-sm"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#C5E4D3] tracking-wide">
              Pembacaan Sensor Terakhir (lastReading)
            </p>
            <h2 className="mt-1.5 text-lg sm:text-xl font-semibold text-white font-mono truncate">
              {reading.deviceCode || reading.deviceId}
            </h2>
          </div>
          <GasStatusBadge status={reading.gasStatus} size="sm" />
        </div>

        <div className="mt-6 flex items-baseline gap-2.5">
          <span
            data-testid="last-reading-raw"
            className="text-4xl sm:text-5xl font-bold font-mono tracking-tight text-white"
          >
            {reading.rawValue}
          </span>
          <span className="text-sm font-mono text-[#CBE5D6]">
            / {thresholds.adcMaxValue} ADC ({pct}%)
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-[#C5E4D3]">Waktu Pengambilan (capturedAt)</span>
          <span className="font-mono text-white">{formatDateTimeId(reading.capturedAt)}</span>
        </div>
      </div>

      {/* Calibrated Scale Bar with Warning & Danger Threshold Markers */}
      <div className="mt-6">
        <div className="relative h-3.5 w-full rounded-full bg-[#104230]/80 overflow-hidden">
          <div
            className={`h-full transition-[width] duration-300 ease-out rounded-full ${barColor}`}
            style={{ width: `${pct}%` }}
          />
          <div
            title={`Warning: ${thresholds.warningThreshold}`}
            className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
            style={{ left: `${warnPct}%` }}
          />
          <div
            title={`Danger: ${thresholds.dangerThreshold}`}
            className="absolute top-0 bottom-0 w-0.5 bg-rose-300"
            style={{ left: `${dangerPct}%` }}
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs font-mono text-[#CBE5D6]">
          <span>0</span>
          <span className="text-amber-200">Warning {thresholds.warningThreshold}</span>
          <span className="text-rose-200">Danger {thresholds.dangerThreshold}</span>
          <span>{thresholds.adcMaxValue}</span>
        </div>
      </div>
    </section>
  );
}
