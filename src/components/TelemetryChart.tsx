import { useMemo, useState } from 'react';
import type { SensorReading, SystemSettings } from '../shared/telemetry';
import { formatDateTimeId, formatTimeId } from '../lib/api';

interface TelemetryChartProps {
  readings: SensorReading[];
  thresholds: SystemSettings;
  height?: number;
  title?: string;
}

export function TelemetryChart({
  readings,
  thresholds,
  height = 240,
  title = 'Grafik Tren Nilai ADC Sensor',
}: TelemetryChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // Order oldest -> newest left-to-right
  const ordered = useMemo(
    () => [...(Array.isArray(readings) ? readings : [])].sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt)),
    [readings]
  );

  const width = 760;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const yMax = Math.max(thresholds.adcMaxValue, thresholds.dangerThreshold + 100);

  const points = useMemo(() => {
    if (ordered.length === 0) return [];
    return ordered.map((r, i) => {
      const x =
        ordered.length === 1
          ? padLeft + innerW / 2
          : padLeft + (i / (ordered.length - 1)) * innerW;
      const clampedY = Math.max(0, Math.min(r.rawValue, yMax));
      const y = padTop + innerH - (clampedY / yMax) * innerH;
      return { x, y, reading: r };
    });
  }, [ordered, innerW, innerH, yMax]);

  const polylinePath = useMemo(() => {
    if (points.length === 0) return '';
    return points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }, [points]);

  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const base = padTop + innerH;
    return `${polylinePath} L ${points[points.length - 1].x.toFixed(1)} ${base} L ${points[0].x.toFixed(1)} ${base} Z`;
  }, [polylinePath, points, innerH]);

  const warnY = padTop + innerH - (thresholds.warningThreshold / yMax) * innerH;
  const dangerY = padTop + innerH - (thresholds.dangerThreshold / yMax) * innerH;
  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;

  return (
    <div className="h-full flex flex-col justify-between bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-4 sm:p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-semibold text-[#186A50]">{title}</h3>
        <div className="flex items-center gap-4 text-xs text-[#4A5B54] font-mono">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-600 inline-block" aria-hidden="true" />
            Warning ({thresholds.warningThreshold})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-rose-600 inline-block" aria-hidden="true" />
            Danger ({thresholds.dangerThreshold})
          </span>
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-sm text-[#4A5B54] border border-dashed border-[#185E45]/20 rounded-lg">
          Tidak ada data pembacaan pada rentang waktu yang dipilih.
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label={title}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="adcAreaGrad" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#359B5E" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#359B5E" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const val = Math.round(yMax * ratio);
              const y = padTop + innerH - ratio * innerH;
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={y}
                    y2={y}
                    stroke="#DCE6E0"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#5A6D65] text-[10px] font-mono"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Threshold Reference Lines */}
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={warnY}
              y2={warnY}
              stroke="#d97706"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={dangerY}
              y2={dangerY}
              stroke="#dc2626"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />

            {/* Area & Curve */}
            {points.length > 1 && <path d={areaPath} fill="url(#adcAreaGrad)" />}
            <path
              d={polylinePath}
              fill="none"
              stroke="#186A50"
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Data nodes & hover hit zones */}
            {points.map((pt, i) => {
              const nodeColor =
                pt.reading.gasStatus === 'DANGER'
                  ? '#dc2626'
                  : pt.reading.gasStatus === 'WARNING'
                    ? '#d97706'
                    : '#186A50';
              const isHovered = hoverIdx === i;
              return (
                <g key={pt.reading.id}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHovered ? 5 : points.length > 35 ? 2 : 3}
                    fill={nodeColor}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <rect
                    x={pt.x - Math.max(6, innerW / Math.max(points.length * 2, 1))}
                    y={padTop}
                    width={Math.max(12, innerW / Math.max(points.length, 1))}
                    height={innerH}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoverIdx(i)}
                    onClick={() => setHoverIdx(i)}
                  />
                </g>
              );
            })}

            {/* X-axis start/mid/end time labels */}
            {points.length > 0 && (
              <>
                <text
                  x={points[0].x}
                  y={height - 8}
                  textAnchor="start"
                  className="fill-[#5A6D65] text-[10px] font-mono"
                >
                  {formatTimeId(points[0].reading.capturedAt)}
                </text>
                {points.length > 2 && (
                  <text
                    x={points[Math.floor(points.length / 2)].x}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-[#5A6D65] text-[10px] font-mono"
                  >
                    {formatTimeId(points[Math.floor(points.length / 2)].reading.capturedAt)}
                  </text>
                )}
                {points.length > 1 && (
                  <text
                    x={points[points.length - 1].x}
                    y={height - 8}
                    textAnchor="end"
                    className="fill-[#5A6D65] text-[10px] font-mono"
                  >
                    {formatTimeId(points[points.length - 1].reading.capturedAt)}
                  </text>
                )}
              </>
            )}

            {/* Hover crosshair */}
            {activePoint && (
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={padTop}
                y2={padTop + innerH}
                stroke="#4A5B54"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}
          </svg>

          {activePoint && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#185E45] text-white text-xs font-mono">
              <span>{activePoint.reading.deviceCode || activePoint.reading.deviceId}</span>
              <span>
                ADC: <strong className="text-white">{activePoint.reading.rawValue}</strong> ·{' '}
                {activePoint.reading.gasStatus}
              </span>
              <span className="text-[#C5E4D3]">{formatDateTimeId(activePoint.reading.capturedAt)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
