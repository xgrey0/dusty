import React, { useMemo } from 'react';
import { BarChart3, LineChart, PieChart, Plus, Trash2 } from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import {
  ACTIVITY_META,
  ActivityType,
  ChartDataPoint,
  ChartDataSource,
  ChartWidgetStyle,
  CustomDashboardWidget,
  DashboardItemHeight,
} from '../types/study';
import {
  generateId,
  getBlockDurationMinutes,
  getBlockRuntimeStatus,
  getWeekDates,
} from '../utils/dateUtils';

const CHART_COLORS = [
  '#FED7B8',
  '#FF94A4',
  '#9ED19B',
  '#FFB987',
  '#C9B3EB',
  '#FFD48A',
  '#E8B7CE',
  '#E6C7B2',
];

const SOURCE_LABELS: { id: ChartDataSource; label: string; defaultUnit: string }[] = [
  { id: 'weekly_hours', label: 'Weekly Study Hours', defaultUnit: 'hrs' },
  { id: 'subject_hours', label: 'Hours by Subject', defaultUnit: 'hrs' },
  { id: 'activity_breakdown', label: 'Time by Activity Type', defaultUnit: 'hrs' },
  { id: 'completion_status', label: 'Task Completion Status', defaultUnit: 'tasks' },
  { id: 'custom', label: 'Custom Data Series', defaultUnit: 'pts' },
];

interface ResolvedPoint {
  id: string;
  label: string;
  value: number;
  secondaryValue?: number;
  color: string;
}

interface DashboardChartWidgetProps {
  widget: CustomDashboardWidget;
  height: DashboardItemHeight;
  isEditing: boolean;
  onUpdate: (patch: Partial<CustomDashboardWidget>) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const p1 = polarToCartesian(cx, cy, outerR, endAngle);
  const p2 = polarToCartesian(cx, cy, outerR, startAngle);
  const p3 = polarToCartesian(cx, cy, innerR, startAngle);
  const p4 = polarToCartesian(cx, cy, innerR, endAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M', p1.x, p1.y,
    'A', outerR, outerR, 0, largeArc, 0, p2.x, p2.y,
    'L', p3.x, p3.y,
    'A', innerR, innerR, 0, largeArc, 1, p4.x, p4.y,
    'Z',
  ].join(' ');
}

export const DashboardChartWidget: React.FC<DashboardChartWidgetProps> = ({
  widget,
  height,
  isEditing,
  onUpdate,
}) => {
  const { data, selectedDate, nowMs } = useStudy();

  const style: ChartWidgetStyle = widget.chartStyle || 'bar';
  const source: ChartDataSource = widget.chartDataSource || 'weekly_hours';
  const unit =
    widget.chartUnit !== undefined
      ? widget.chartUnit
      : SOURCE_LABELS.find((s) => s.id === source)?.defaultUnit || '';

  const points: ResolvedPoint[] = useMemo(() => {
    if (source === 'weekly_hours') {
      const week = getWeekDates(selectedDate, data.settings.weekStartsOn);
      return week.map((d, idx) => {
        const dt = new Date(
          Number(d.slice(0, 4)),
          Number(d.slice(5, 7)) - 1,
          Number(d.slice(8, 10))
        );
        const dayLabel = dt.toLocaleDateString(undefined, { weekday: 'short' });
        let plannedMins = 0;
        let completedMins = 0;
        for (const b of data.blocks) {
          if (b.date === d && ACTIVITY_META[b.activityType].isStudy) {
            const m = getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
            plannedMins += m;
            if (b.completed) completedMins += m;
          }
        }
        return {
          id: d,
          label: dayLabel,
          value: Math.round((plannedMins / 60) * 10) / 10,
          secondaryValue: Math.round((completedMins / 60) * 10) / 10,
          color: CHART_COLORS[idx % CHART_COLORS.length],
        };
      });
    }

    if (source === 'subject_hours') {
      const map = new Map<string, number>();
      for (const b of data.blocks) {
        if (!ACTIVITY_META[b.activityType].isStudy) continue;
        const m = getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
        map.set(b.subject, (map.get(b.subject) || 0) + m);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([subj, mins], idx) => ({
          id: subj,
          label: subj,
          value: Math.round((mins / 60) * 10) / 10,
          color: CHART_COLORS[idx % CHART_COLORS.length],
        }));
    }

    if (source === 'activity_breakdown') {
      const map = new Map<ActivityType, number>();
      for (const b of data.blocks) {
        const m = getBlockDurationMinutes(b.startTime, b.endTime, b.crossesMidnight);
        map.set(b.activityType, (map.get(b.activityType) || 0) + m);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([type, mins]) => ({
          id: type,
          label: ACTIVITY_META[type].shortLabel,
          value: Math.round((mins / 60) * 10) / 10,
          color: ACTIVITY_META[type].accentHex,
        }));
    }

    if (source === 'completion_status') {
      let completed = 0;
      let activeOrUpcoming = 0;
      let overdue = 0;
      for (const b of data.blocks) {
        const st = getBlockRuntimeStatus(b, nowMs);
        if (st === 'completed') completed += 1;
        else if (st === 'overdue') overdue += 1;
        else activeOrUpcoming += 1;
      }
      if (completed + activeOrUpcoming + overdue === 0) return [];
      return [
        { id: 'completed', label: 'Completed', value: completed, color: '#9ED19B' },
        { id: 'upcoming', label: 'Scheduled', value: activeOrUpcoming, color: '#FED7B8' },
        { id: 'overdue', label: 'Overdue', value: overdue, color: '#FF94A4' },
      ].filter((p) => p.value > 0);
    }

    const customList = widget.chartCustomData || [];
    return customList.map((pt, idx) => ({
      id: pt.id,
      label: pt.label || `Item ${idx + 1}`,
      value: Math.max(0, pt.value),
      color: pt.color || CHART_COLORS[idx % CHART_COLORS.length],
    }));
  }, [source, selectedDate, data.settings.weekStartsOn, data.blocks, nowMs, widget.chartCustomData]);

  const svgHeightClass =
    height === 'compact' ? 'h-40' : height === 'tall' ? 'h-64' : 'h-48';

  const totalValue = points.reduce((acc, p) => acc + p.value, 0);
  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.value, p.secondaryValue || 0))
  );
  const hasSecondary = points.some((p) => typeof p.secondaryValue === 'number');

  const handleCustomRowChange = (idx: number, patch: Partial<ChartDataPoint>) => {
    const base = widget.chartCustomData || [];
    const next = base.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onUpdate({ chartCustomData: next });
  };

  const handleAddCustomRow = () => {
    const base = widget.chartCustomData || [];
    onUpdate({
      chartCustomData: [
        ...base,
        {
          id: generateId('pt'),
          label: `Point ${base.length + 1}`,
          value: 10,
          color: CHART_COLORS[base.length % CHART_COLORS.length],
        },
      ],
    });
  };

  const handleRemoveCustomRow = (idx: number) => {
    const base = widget.chartCustomData || [];
    onUpdate({
      chartCustomData: base.filter((_, i) => i !== idx),
    });
  };

  const renderChart = () => {
    if (points.length === 0 || (style === 'pie' && totalValue <= 0)) {
      return (
        <div className="surface-espresso rounded-xl border-dashed p-6 text-center text-xs text-[#E5CFC2]">
          No schedule data yet for this chart. Add study blocks or switch the data source to Custom Data.
        </div>
      );
    }

    if (style === 'pie') {
      const cx = 90;
      const cy = 90;
      const outerR = 76;
      const innerR = 46;
      const nonZero = points.filter((p) => p.value > 0);
      let currentAngle = 0;

      return (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative shrink-0 w-44 h-44 flex items-center justify-center">
            <svg viewBox="0 0 180 180" className="w-full h-full">
              {nonZero.length === 1 ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={(outerR + innerR) / 2}
                  fill="none"
                  stroke={nonZero[0].color}
                  strokeWidth={outerR - innerR}
                />
              ) : (
                nonZero.map((pt) => {
                  const sliceAngle = (pt.value / totalValue) * 360;
                  const start = currentAngle;
                  const end = currentAngle + sliceAngle;
                  currentAngle = end;
                  const d = describeDonutArc(cx, cy, outerR, innerR, start, end - 1.2);
                  return (
                    <path key={pt.id} d={d} fill={pt.color}>
                      <title>{`${pt.label}: ${pt.value}${unit ? ` ${unit}` : ''}`}</title>
                    </path>
                  );
                })
              )}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono-tabular text-lg font-bold text-[#FDF5EE]">
                {Math.round(totalValue * 10) / 10}
              </span>
              {unit && <span className="text-[11px] text-[#E5CFC2]">{unit}</span>}
            </div>
          </div>

          <div className="flex-1 w-full space-y-2 min-w-0">
            {points.map((pt) => {
              const pct = totalValue > 0 ? Math.round((pt.value / totalValue) * 100) : 0;
              return (
                <div
                  key={pt.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: pt.color }}
                    />
                    <span className="truncate text-[#FDF5EE] font-medium">{pt.label}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                    <span className="text-[#FED7B8] font-semibold">
                      {pt.value}
                      {unit ? ` ${unit}` : ''}
                    </span>
                    <span className="text-[#E5CFC2]/75 w-9 text-right">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (style === 'line') {
      const width = 460;
      const chartH = 190;
      const padL = 34;
      const padR = 16;
      const padT = 22;
      const padB = 30;
      const plotW = width - padL - padR;
      const plotH = chartH - padT - padB;

      const coords = points.map((pt, idx) => {
        const x =
          points.length === 1
            ? padL + plotW / 2
            : padL + (idx / (points.length - 1)) * plotW;
        const y = padT + plotH - (pt.value / maxVal) * plotH;
        const y2 =
          typeof pt.secondaryValue === 'number'
            ? padT + plotH - (pt.secondaryValue / maxVal) * plotH
            : null;
        return { ...pt, x, y, y2 };
      });

      const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
      const areaPath =
        coords.length > 1
          ? `${linePath} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${
              padT + plotH
            } Z`
          : '';
      const secondaryPath = hasSecondary
        ? coords
            .filter((c) => c.y2 !== null)
            .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y2}`)
            .join(' ')
        : '';

      const gradientId = `lineGrad_${widget.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

      return (
        <div className="space-y-2">
          <svg viewBox={`0 0 ${width} ${chartH}`} className={`w-full ${svgHeightClass}`}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FED7B8" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#FED7B8" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {[0, 0.33, 0.66, 1].map((frac, idx) => {
              const y = padT + plotH * (1 - frac);
              const tickVal = Math.round(maxVal * frac * 10) / 10;
              return (
                <g key={idx}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke="rgba(254, 215, 184, 0.14)"
                    strokeDasharray={frac === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#E5CFC2"
                    fontSize="9"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tickVal}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#FED7B8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {secondaryPath && (
              <path
                d={secondaryPath}
                fill="none"
                stroke="#9ED19B"
                strokeWidth="2"
                strokeDasharray="4 3"
                strokeLinecap="round"
              />
            )}

            {coords.map((c) => (
              <g key={c.id}>
                <circle cx={c.x} cy={c.y} r="4.5" fill="#FED7B8" stroke="#3E0F12" strokeWidth="1.5">
                  <title>{`${c.label}: ${c.value}${unit ? ` ${unit}` : ''}`}</title>
                </circle>
                {c.y2 !== null && (
                  <circle cx={c.x} cy={c.y2} r="3.5" fill="#9ED19B" stroke="#3E0F12" strokeWidth="1.5">
                    <title>{`${c.label} completed: ${c.secondaryValue}${unit ? ` ${unit}` : ''}`}</title>
                  </circle>
                )}
                {coords.length <= 10 && (
                  <text
                    x={c.x}
                    y={Math.max(12, c.y - 8)}
                    textAnchor="middle"
                    fill="#FDF5EE"
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {c.value}
                  </text>
                )}
                <text
                  x={c.x}
                  y={chartH - 8}
                  textAnchor="middle"
                  fill="#E5CFC2"
                  fontSize="10"
                >
                  {c.label.length > 9 ? `${c.label.slice(0, 8)}…` : c.label}
                </text>
              </g>
            ))}
          </svg>

          {hasSecondary && (
            <div className="flex items-center justify-end gap-4 text-[11px] text-[#E5CFC2]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#FED7B8]" />
                <span>Planned</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#9ED19B]" />
                <span>Completed</span>
              </span>
            </div>
          )}
        </div>
      );
    }

    // Default: Bar Chart
    const width = 460;
    const chartH = 190;
    const padL = 34;
    const padR = 12;
    const padT = 22;
    const padB = 30;
    const plotW = width - padL - padR;
    const plotH = chartH - padT - padB;
    const slotW = plotW / points.length;
    const barW = Math.min(42, Math.max(14, slotW * 0.58));

    return (
      <div className="space-y-2">
        <svg viewBox={`0 0 ${width} ${chartH}`} className={`w-full ${svgHeightClass}`}>
          {[0, 0.33, 0.66, 1].map((frac, idx) => {
            const y = padT + plotH * (1 - frac);
            const tickVal = Math.round(maxVal * frac * 10) / 10;
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  stroke="rgba(254, 215, 184, 0.14)"
                  strokeDasharray={frac === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="#E5CFC2"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {tickVal}
                </text>
              </g>
            );
          })}

          {points.map((pt, idx) => {
            const cx = padL + idx * slotW + slotW / 2;
            const barH = Math.max(pt.value > 0 ? 3 : 0, (pt.value / maxVal) * plotH);
            const y = padT + plotH - barH;
            const compH =
              typeof pt.secondaryValue === 'number' && pt.secondaryValue > 0
                ? Math.max(3, (pt.secondaryValue / maxVal) * plotH)
                : 0;
            const barFill = source === 'weekly_hours' ? '#FED7B8' : pt.color;

            return (
              <g key={pt.id}>
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="4"
                  fill={barFill}
                  fillOpacity={hasSecondary ? 0.35 : 0.92}
                >
                  <title>{`${pt.label}: ${pt.value}${unit ? ` ${unit}` : ''}`}</title>
                </rect>
                {compH > 0 && (
                  <rect
                    x={cx - barW / 2}
                    y={padT + plotH - compH}
                    width={barW}
                    height={compH}
                    rx="4"
                    fill="#FED7B8"
                  >
                    <title>{`${pt.label} completed: ${pt.secondaryValue}${unit ? ` ${unit}` : ''}`}</title>
                  </rect>
                )}
                <text
                  x={cx}
                  y={Math.max(12, y - 5)}
                  textAnchor="middle"
                  fill="#FDF5EE"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pt.value}
                </text>
                <text
                  x={cx}
                  y={chartH - 8}
                  textAnchor="middle"
                  fill="#E5CFC2"
                  fontSize="10"
                >
                  {pt.label.length > 9 ? `${pt.label.slice(0, 8)}…` : pt.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hasSecondary && (
          <div className="flex items-center justify-end gap-4 text-[11px] text-[#E5CFC2]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-[#FED7B8]/40 border border-[#FED7B8]" />
              <span>Planned</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm bg-[#FED7B8]" />
              <span>Completed</span>
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3 flex-1 flex flex-col justify-between">
      {renderChart()}

      {isEditing && (
        <div className="surface-espresso rounded-xl p-3.5 space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] text-[#E5CFC2] mb-1">Chart type</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[rgba(254,215,184,0.2)] bg-[#59171B]/45 p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdate({ chartStyle: 'line' })}
                  className={`inline-flex items-center justify-center gap-1 rounded py-1 text-[11px] font-medium ${
                    style === 'line'
                      ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                      : 'text-[#E5CFC2]'
                  }`}
                >
                  <LineChart className="h-3 w-3" />
                  <span>Line</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ chartStyle: 'bar' })}
                  className={`inline-flex items-center justify-center gap-1 rounded py-1 text-[11px] font-medium ${
                    style === 'bar'
                      ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                      : 'text-[#E5CFC2]'
                  }`}
                >
                  <BarChart3 className="h-3 w-3" />
                  <span>Bar</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate({ chartStyle: 'pie' })}
                  className={`inline-flex items-center justify-center gap-1 rounded py-1 text-[11px] font-medium ${
                    style === 'pie'
                      ? 'bg-[#FED7B8] text-[#3A1214] font-semibold'
                      : 'text-[#E5CFC2]'
                  }`}
                >
                  <PieChart className="h-3 w-3" />
                  <span>Pie</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#E5CFC2] mb-1">Data source</label>
              <select
                value={source}
                onChange={(e) => {
                  const nextSrc = e.target.value as ChartDataSource;
                  const meta = SOURCE_LABELS.find((s) => s.id === nextSrc);
                  onUpdate({
                    chartDataSource: nextSrc,
                    chartUnit: meta?.defaultUnit || '',
                    chartCustomData:
                      nextSrc === 'custom' && (!widget.chartCustomData || widget.chartCustomData.length === 0)
                        ? [
                            { id: generateId('pt'), label: 'Mock 1', value: 72, color: CHART_COLORS[0] },
                            { id: generateId('pt'), label: 'Mock 2', value: 84, color: CHART_COLORS[1] },
                            { id: generateId('pt'), label: 'Mock 3', value: 91, color: CHART_COLORS[2] },
                          ]
                        : widget.chartCustomData,
                  });
                }}
                className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-2.5 py-1.5 text-xs text-[#FDF5EE]"
              >
                {SOURCE_LABELS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-[#E5CFC2] mb-1">Unit</label>
              <input
                type="text"
                value={widget.chartUnit ?? unit}
                onChange={(e) => onUpdate({ chartUnit: e.target.value })}
                placeholder="hrs / pts / %"
                className="w-full rounded-lg border border-[rgba(254,215,184,0.22)] bg-[#59171B]/45 px-2.5 py-1.5 text-xs text-[#FDF5EE]"
              />
            </div>
          </div>

          {source === 'custom' && (
            <div className="space-y-2 border-t border-[rgba(254,215,184,0.14)] pt-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#FED7B8]">Custom Data Points</span>
                <button
                  type="button"
                  onClick={handleAddCustomRow}
                  className="inline-flex items-center gap-1 rounded bg-[#FED7B8] px-2 py-1 text-[11px] font-semibold text-[#3A1214] hover:bg-[#E5B999]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Point</span>
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {(widget.chartCustomData || []).map((pt, idx) => (
                  <div key={pt.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={pt.label}
                      onChange={(e) => handleCustomRowChange(idx, { label: e.target.value })}
                      placeholder="Label"
                      className="flex-1 rounded border border-[rgba(254,215,184,0.2)] bg-[#59171B]/45 px-2 py-1 text-xs text-[#FDF5EE]"
                    />
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={pt.value}
                      onChange={(e) =>
                        handleCustomRowChange(idx, {
                          value: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-20 rounded border border-[rgba(254,215,184,0.2)] bg-[#59171B]/45 px-2 py-1 font-mono-tabular text-xs text-[#FDF5EE]"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomRow(idx)}
                      aria-label="Remove point"
                      className="rounded p-1 text-[#E5CFC2] hover:bg-[#9B1B30] hover:text-[#FFD6DC]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
