import React from 'react';
import { Calendar } from 'lucide-react';

const PERIODS = [
  { id: 'day', label: 'Día' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
  { id: 'year', label: 'Año' },
  { id: 'custom', label: 'Rango' },
];

export default function PeriodSelector({ period, onChange, customRange, onCustomChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center p-1 rounded-xl bg-surface border border-subtle">
        {PERIODS.map((p) => {
          const active = period === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange(p.id)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                active
                  ? 'bg-emerald-600 text-white'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {period === 'custom' && (
        <div className="flex items-center gap-1.5 text-xs">
          <Calendar className="w-3.5 h-3.5 text-muted hidden sm:block" />
          <input
            type="date"
            value={customRange.from}
            onChange={(e) => onCustomChange({ ...customRange, from: e.target.value })}
            className="input-base rounded-lg px-2 py-1.5 text-xs tabular-nums"
          />
          <span className="text-muted">a</span>
          <input
            type="date"
            value={customRange.to}
            onChange={(e) => onCustomChange({ ...customRange, to: e.target.value })}
            className="input-base rounded-lg px-2 py-1.5 text-xs tabular-nums"
          />
        </div>
      )}
    </div>
  );
}
