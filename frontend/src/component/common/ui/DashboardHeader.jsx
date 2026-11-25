import React from 'react';
import LiveClock from './LiveClock';

export default function DashboardHeader({
  greeting,
  badge,
  meta,
  actions,
  highlightAction,
  showLiveClock = true,
  className = '',
}) {
  return (
    <div className={`w-full rounded-2xl bg-surface/90 border border-line/70 shadow-card relative overflow-hidden backdrop-blur-md ${className}`}>
      {/* Top Brand 2px Accent Line */}
      <div className="w-full h-[2px] bg-gradient-to-r from-primary via-primary-light to-secondary/80" />

      {/* Main Header Strip with Subtle Brand Atmosphere */}
      <div className="px-4 py-4 sm:px-6 sm:py-5 relative overflow-hidden">
        {/* Ambient Top-Right Brand Wash (Desktop only to prevent mobile clutter) */}
        <div className="hidden lg:block absolute top-0 right-0 w-96 h-full pointer-events-none bg-[radial-gradient(ellipse_at_top_right,rgba(var(--color-primary),0.08),transparent_70%)]" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          {/* Identity & Meta */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink font-sans">
                {greeting}
              </h1>
              {badge && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 shadow-xs">
                  {badge}
                </span>
              )}
            </div>
            {meta && (
              <p className="text-xs font-medium text-ink-muted leading-relaxed">
                {meta}
              </p>
            )}
          </div>

          {/* Action CTAs & Live Clock */}
          <div className="flex items-center flex-wrap gap-2.5 shrink-0">
            {showLiveClock && (
              <span className="hidden sm:inline-flex">
                <LiveClock />
              </span>
            )}
            {highlightAction}
            {actions}
          </div>
        </div>
      </div>
    </div>
  );
}
