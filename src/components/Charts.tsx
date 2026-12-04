import React from 'react';

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
  sublabel?: string;
}

export function HorizontalBarChart({
  data,
  currencySymbol = '₹',
  emptyText = 'No chart data recorded yet.',
}: {
  data: BarDatum[];
  currencySymbol?: string;
  emptyText?: string;
}) {
  if (!data || data.length === 0) {
    return <p className="text-sm font-medium text-slate-700 py-6 text-center">{emptyText}</p>;
  }
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="space-y-3.5">
      {data.map((item) => {
        const pct = Math.max(4, Math.min(100, (item.value / maxVal) * 100));
        return (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-slate-900 truncate">{item.label}</span>
              <span className="font-mono-tabular font-semibold text-slate-950 shrink-0">
                {currencySymbol}
                {item.value.toFixed(0)}
                {item.sublabel ? ` · ${item.sublabel}` : ''}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: item.color || '#15803D',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function VerticalTrendChart({
  data,
  currencySymbol = '₹',
}: {
  data: { label: string; value: number }[];
  currencySymbol?: string;
}) {
  if (!data || data.length === 0) {
    return <p className="text-sm font-medium text-slate-700 py-6 text-center">No timeline data available.</p>;
  }
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className="w-full pt-2">
      <div className="flex items-end gap-2 sm:gap-3 h-44 border-b border-slate-300 pb-2">
        {data.map((item) => {
          const heightPct = Math.max(6, Math.round((item.value / maxVal) * 100));
          return (
            <div key={item.label} className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group">
              <span className="text-xs font-mono-tabular font-semibold text-slate-900 mb-1 truncate">
                {item.value > 0 ? `${currencySymbol}${Math.round(item.value)}` : '0'}
              </span>
              <div
                className="w-full max-w-[44px] rounded-t-md bg-emerald-700 group-hover:bg-emerald-600 transition-colors"
                style={{ height: `${heightPct}%` }}
                title={`${item.label}: ${currencySymbol}${item.value.toFixed(2)}`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2 sm:gap-3 pt-2">
        {data.map((item) => (
          <div key={item.label} className="flex-1 text-center text-xs font-semibold text-slate-800 truncate">
            {item.label}
          </div>
        ))}
      </div>
    </div>
  );
}
