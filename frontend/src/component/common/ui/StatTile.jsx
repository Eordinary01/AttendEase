import React from 'react';
import Badge from './Badge';
import Progress from './Progress';
import Sparkline from './Sparkline';

const StatTile = ({
  label,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendDirection = 'up',
  status,
  progress,
  progressColor = 'primary',
  sparklineData,
  sparklineColor = 'primary',
  className = '',
  highlight = false,
  onClick,
}) => {
  const isPositive = trendDirection === 'up' || (typeof trend === 'string' && trend.startsWith('+'));
  const trendTone = isPositive ? 'text-status-success-text bg-status-success-bg/80 border-status-success-border/80' : 'text-status-error-text bg-status-error-bg/80 border-status-error-border/80';
  const trendSymbol = isPositive ? '↑' : '↓';

  return (
    <div
      onClick={onClick}
      className={`
        bg-surface rounded-2xl border p-5 sm:p-6 transition-all duration-200 shadow-card
        ${highlight ? 'border-primary ring-2 ring-primary/15 bg-primary/5' : 'border-line/70 hover:border-primary/40 hover:shadow-cardhover'}
        ${onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''}
        ${className}
      `}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
          {label}
        </span>
        {status ? (
          <Badge tone={status.tone || 'primary'}>
            {status.text || status}
          </Badge>
        ) : Icon ? (
          <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary flex-shrink-0 shadow-xs">
            <Icon className="w-4 h-4" />
          </div>
        ) : null}
      </div>

      <div className="flex items-baseline gap-2">
        <div aria-live="polite" className="text-2xl sm:text-3xl font-black tracking-tight text-ink font-sans tnum">
          {value !== undefined && value !== null ? value : '—'}
        </div>
        {subtitle && (
          <span className="text-xs text-ink-muted truncate font-medium">
            {subtitle}
          </span>
        )}
      </div>

      {trend && (
        <div className="mt-3 flex items-center gap-2 text-xs">
          <span className={`inline-flex items-center gap-1 font-semibold border px-2 py-0.5 rounded-full text-[11px] font-mono tnum ${trendTone}`}>
            <span>{trendSymbol}</span>
            <span>{trend}</span>
          </span>
          <span className="text-ink-muted/70 text-[11px]">vs last period</span>
        </div>
      )}

      {typeof progress === 'number' && (
        <div className="mt-3">
          <Progress value={progress} color={progressColor} />
        </div>
      )}

      {Array.isArray(sparklineData) && sparklineData.length > 1 && (
        <div className="mt-3 pt-1">
          <Sparkline data={sparklineData} color={sparklineColor} height={28} />
        </div>
      )}
    </div>
  );
};

export default StatTile;
