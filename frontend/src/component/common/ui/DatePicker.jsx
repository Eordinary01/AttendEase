import React from 'react';
import { Calendar } from 'lucide-react';

const baseField = `
  w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink
  placeholder:text-ink-faint transition-colors
  hover:border-primary/40
  focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20
  disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-surface-subtle
`;

export const DatePicker = ({
  label,
  value,
  onChange,
  error,
  hint,
  min,
  max,
  disabled = false,
  range = false,
  id,
  className = '',
  dense = false,
  ...props
}) => {
  const fieldId = id || label || 'date-picker';
  const heightClass = dense ? 'h-7 text-xs py-1' : 'h-9 text-sm py-1.5';

  if (range) {
    const startVal = typeof value === 'object' && value ? value.start || '' : '';
    const endVal = typeof value === 'object' && value ? value.end || '' : '';

    return (
      <div className={className}>
        {label && (
          <label className="block text-xs font-semibold text-ink mb-1">{label}</label>
        )}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
            <input
              type="date"
              value={startVal}
              min={min}
              max={endVal || max}
              disabled={disabled}
              onChange={(e) => onChange && onChange({ start: e.target.value, end: endVal })}
              className={`${baseField} ${heightClass} pl-8 ${error ? 'border-status-error-text' : ''}`}
              {...props}
            />
          </div>
          <span className="text-xs text-ink-muted font-bold">→</span>
          <div className="relative flex-1">
            <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
            <input
              type="date"
              value={endVal}
              min={startVal || min}
              max={max}
              disabled={disabled}
              onChange={(e) => onChange && onChange({ start: startVal, end: e.target.value })}
              className={`${baseField} ${heightClass} pl-8 ${error ? 'border-status-error-text' : ''}`}
              {...props}
            />
          </div>
        </div>
        {error ? (
          <p className="mt-1 text-xs font-medium text-status-error-text" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-1 text-xs text-ink-muted">{hint}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={className}>
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-ink mb-1">
          {label}
        </label>
      )}
      <div className="relative">
        <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
        <input
          id={fieldId}
          type="date"
          value={value || ''}
          onChange={(e) => onChange && onChange(e.target.value)}
          min={min}
          max={max}
          disabled={disabled}
          className={`
            ${baseField}
            ${heightClass}
            pl-8
            ${error ? 'border-status-error-text focus:border-status-error-text focus:ring-status-error-text' : ''}
          `}
          {...props}
        />
      </div>
      {error ? (
        <p className="mt-1 text-xs font-medium text-status-error-text" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
};

export default DatePicker;
