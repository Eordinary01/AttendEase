import React from 'react';
import { Switch as HeadlessSwitch } from '@headlessui/react';

export const Switch = ({
  checked = false,
  onChange,
  label,
  description,
  disabled = false,
  size = 'md',
  className = '',
}) => {
  const isSm = size === 'sm';

  const switchComponent = (
    <HeadlessSwitch
      checked={checked}
      onChange={onChange}
      disabled={disabled}
      className={`
        relative inline-flex shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out
        focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface
        ${isSm ? 'h-5 w-9' : 'h-6 w-11'}
        ${checked ? 'bg-primary' : 'bg-line-strong'}
        ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
        ${className}
      `}
    >
      <span className="sr-only">{label || 'Toggle setting'}</span>
      <span
        aria-hidden="true"
        className={`
          pointer-events-none inline-block transform rounded-full bg-surface shadow-xs ring-0 transition duration-200 ease-in-out
          ${isSm ? 'h-4 w-4' : 'h-5 w-5'}
          ${isSm ? (checked ? 'translate-x-4' : 'translate-x-0') : (checked ? 'translate-x-5' : 'translate-x-0')}
        `}
      />
    </HeadlessSwitch>
  );

  if (!label) return switchComponent;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <label
          onClick={() => !disabled && onChange(!checked)}
          className={`text-xs sm:text-sm font-semibold text-ink cursor-pointer select-none ${
            disabled ? 'opacity-50 cursor-not-allowed' : ''
          }`}
        >
          {label}
        </label>
        {description && (
          <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      {switchComponent}
    </div>
  );
};

export default Switch;
