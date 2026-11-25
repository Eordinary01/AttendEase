import React, { useState } from 'react';
import { Info, CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';

const toneMap = {
  info: {
    bg: 'bg-status-info-bg',
    border: 'border-status-info-border',
    text: 'text-status-info-text',
    Icon: Info,
  },
  success: {
    bg: 'bg-status-success-bg',
    border: 'border-status-success-border',
    text: 'text-status-success-text',
    Icon: CheckCircle2,
  },
  warning: {
    bg: 'bg-status-warning-bg',
    border: 'border-status-warning-border',
    text: 'text-status-warning-text',
    Icon: AlertTriangle,
  },
  error: {
    bg: 'bg-status-error-bg',
    border: 'border-status-error-border',
    text: 'text-status-error-text',
    Icon: XCircle,
  },
};

export const AlertBanner = ({
  tone = 'info',
  title,
  children,
  icon: CustomIcon,
  dismissible = false,
  onDismiss,
  className = '',
}) => {
  const [dismissed, setDismissed] = useState(false);
  const config = toneMap[tone] || toneMap.info;
  const IconComponent = CustomIcon || config.Icon;

  if (dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    if (onDismiss) onDismiss();
  };

  return (
    <div
      role="alert"
      className={`
        rounded-xl border p-4 flex items-start gap-3 shadow-2xs transition-all duration-150
        ${config.bg} ${config.border} ${config.text}
        ${className}
      `}
    >
      <IconComponent className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0 text-xs sm:text-sm">
        {title && <h4 className="font-bold tracking-tight mb-0.5">{title}</h4>}
        <div className="opacity-90 leading-relaxed font-normal">{children}</div>
      </div>
      {dismissible && (
        <button
          type="button"
          onClick={handleDismiss}
          className="p-1 -mr-1 -mt-1 opacity-70 hover:opacity-100 rounded-lg hover:bg-black/5 transition-opacity shrink-0"
          aria-label="Dismiss banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export default AlertBanner;
