import type { CSSProperties } from "react";

export type SimpleChartPoint = { label: string; value: number };

export function BarChart({
  data,
  valueLabel = "",
}: {
  data: SimpleChartPoint[];
  valueLabel?: string;
}) {
  const width = 720;
  const height = 248;
  const left = 28;
  const right = 16;
  const top = 18;
  const bottom = 42;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, ...data.map((item) => item.value));
  const slot = data.length ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(42, Math.max(12, slot * 0.56));

  return (
    <svg className="w-full overflow-visible" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={valueLabel || "Grafik batang"}>
      <defs>
        <linearGradient id="designBarGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#35C34A" />
          <stop offset="100%" stopColor="#087D17" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const y = top + plotHeight * fraction;
        return <line key={fraction} x1={left} x2={width - right} y1={y} y2={y} stroke="#EAF0EA" strokeDasharray="4 5" />;
      })}
      {data.map((item, index) => {
        const x = left + slot * index + (slot - barWidth) / 2;
        const barHeight = item.value > 0 ? Math.max(4, (item.value / max) * plotHeight) : 0;
        const y = top + plotHeight - barHeight;
        return (
          <g key={`${item.label}-${index}`}>
            {barHeight > 0 && <rect x={x} y={y} width={barWidth} height={barHeight} rx="7" fill="url(#designBarGradient)" />}
            <text x={left + slot * index + slot / 2} y={height - 15} textAnchor="middle" fill="#879487" fontSize="11" fontWeight="600">{item.label}</text>
            {item.value > 0 && <text x={left + slot * index + slot / 2} y={Math.max(12, y - 7)} textAnchor="middle" fill="#38513B" fontSize="10" fontWeight="700">{item.value}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export function AreaChart({
  data,
  valueLabel = "",
}: {
  data: SimpleChartPoint[];
  valueLabel?: string;
}) {
  const width = 720;
  const height = 248;
  const left = 24;
  const right = 18;
  const top = 18;
  const bottom = 42;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, ...data.map((item) => item.value));
  const slot = data.length > 1 ? plotWidth / (data.length - 1) : plotWidth;
  const points = data.map((item, index) => ({
    x: data.length === 1 ? left + plotWidth / 2 : left + slot * index,
    y: top + plotHeight - (item.value / max) * plotHeight,
  }));
  const line = points.map((point) => `${point.x},${point.y}`).join(" ");
  const area = points.length ? `${left},${top + plotHeight} ${line} ${left + (data.length === 1 ? plotWidth : plotWidth)},${top + plotHeight}` : "";

  return (
    <svg className="w-full overflow-visible" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={valueLabel || "Grafik penerimaan"}>
      <defs>
        <linearGradient id="designAreaGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#29B63A" stopOpacity=".25" />
          <stop offset="100%" stopColor="#29B63A" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
        const y = top + plotHeight * fraction;
        return <line key={fraction} x1={left} x2={width - right} y1={y} y2={y} stroke="#EAF0EA" strokeDasharray="4 5" />;
      })}
      {points.length > 1 && <polygon points={area} fill="url(#designAreaGradient)" />}
      {points.length > 1 && <polyline points={line} fill="none" stroke="#087D17" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
      {points.map((point, index) => <g key={`${data[index]?.label}-${index}`}>
        <circle cx={point.x} cy={point.y} r="4.5" fill="#fff" stroke="#087D17" strokeWidth="2.5" />
        <text x={point.x} y={height - 15} textAnchor="middle" fill="#879487" fontSize="11" fontWeight="600">{data[index]?.label}</text>
      </g>)}
    </svg>
  );
}

export function DonutChart({
  firstValue,
  secondValue,
  firstLabel,
  secondLabel,
  centerLabel = "Pembagian",
}: {
  firstValue: number;
  secondValue: number;
  firstLabel: string;
  secondLabel: string;
  centerLabel?: string;
}) {
  const total = Math.max(0, firstValue + secondValue);
  const firstPercent = total ? Math.round((firstValue / total) * 100) : 0;
  const secondPercent = total ? 100 - firstPercent : 0;
  const style = {
    background: total
      ? `conic-gradient(#087D17 0 ${firstPercent}%, #9DE26D ${firstPercent}% 100%)`
      : "conic-gradient(#E7EEE7 0 100%)",
  } as CSSProperties;

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative h-36 w-36 shrink-0 rounded-full" style={style}>
        <div className="absolute inset-[13px] flex flex-col items-center justify-center rounded-full bg-white">
          <strong className="text-2xl font-extrabold tracking-tight text-[#203024]">{total ? `${firstPercent}/${secondPercent}` : "—"}</strong>
          <span className="mt-0.5 text-[10px] font-semibold text-[#839084]">{centerLabel}</span>
        </div>
      </div>
      <div className="grid min-w-[150px] flex-1 gap-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#087D17]" />
          <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className="text-[12px] font-semibold text-[#435345]">{firstLabel}</span><strong className="text-[13px] text-[#263729]">{firstPercent}%</strong></div><span className="text-[11px] text-[#879187]">Rp {firstValue.toLocaleString("id-ID")}</span></div>
        </div>
        <div className="flex items-start gap-2.5">
          <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#9DE26D]" />
          <div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><span className="text-[12px] font-semibold text-[#435345]">{secondLabel}</span><strong className="text-[13px] text-[#263729]">{secondPercent}%</strong></div><span className="text-[11px] text-[#879187]">Rp {secondValue.toLocaleString("id-ID")}</span></div>
        </div>
      </div>
    </div>
  );
}
