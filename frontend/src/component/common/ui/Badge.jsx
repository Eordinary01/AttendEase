import React from 'react';

const tones = {
  neutral: 'bg-surface-subtle/80 border-line text-ink-muted',
  primary: 'bg-primary/10 border-primary/20 text-primary',
  secondary: 'bg-secondary/10 border-secondary/20 text-secondary',
  success: 'bg-status-success-bg border-status-success-border text-status-success-text',
  warning: 'bg-status-warning-bg border-status-warning-border text-status-warning-text',
  danger: 'bg-status-error-bg border-status-error-border text-status-error-text',
  error: 'bg-status-error-bg border-status-error-border text-status-error-text',
  info: 'bg-status-info-bg border-status-info-border text-status-info-text',
};

const Badge = ({ children, tone = 'neutral', dot = true, icon: Icon, className = '', ...rest }) => {
  return (
    <span
      {...rest}
      className={`
        inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shadow-xs
        ${tones[tone] || tones.neutral}
        ${className}
      `}
    >
      {Icon ? (
        <Icon className="w-3 h-3 flex-shrink-0" />
      ) : dot ? (
        <span className="w-1.5 h-1.5 rounded-full bg-current flex-shrink-0 opacity-90" aria-hidden="true" />
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  );
};

export default Badge;
