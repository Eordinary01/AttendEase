import React from 'react';
import { NavLink } from 'react-router-dom';
import { Lock } from 'lucide-react';

/**
 * NavItem — Modern Enterprise ERP Navigation Item.
 * Active: Pill indicator + primary/10 tint + crisp typography + ring-1 ring-primary/20.
 * Inactive: Gentle hover transition + icon micro-motion.
 */
export const NavItem = ({
  item,
  active = false,
  locked = false,
  collapsed = false,
  moduleLabel = '',
  onClick,
}) => {
  const Icon = item.icon;

  if (locked) {
    return (
      <div
        className={`
          relative group/locked flex items-center min-h-[36px] rounded-lg text-xs font-medium
          text-ink-disabled/80 cursor-not-allowed select-none transition-all
          ${collapsed ? 'justify-center px-0 w-9 h-9 mx-auto' : 'px-3 py-1.5 gap-2.5'}
        `}
        role="button"
        aria-disabled="true"
        aria-label={`${item.label} (Locked - Plan Upgrade Required)`}
        tabIndex={0}
      >
        <Icon className="w-4 h-4 flex-shrink-0 text-ink-disabled/70" />

        {!collapsed && (
          <>
            <span className="flex-1 truncate">{item.label}</span>
            <Lock className="w-3.5 h-3.5 text-ink-disabled/60 flex-shrink-0" />
          </>
        )}

        {/* Hover / Focus Tooltip */}
        <div
          className={`
            pointer-events-none absolute z-50 hidden group-hover/locked:flex group-focus/locked:flex flex-col
            rounded-lg bg-surface border border-line px-3 py-2 text-ink text-[11px] shadow-pop whitespace-nowrap
            ${collapsed ? 'left-full ml-2.5 top-1/2 -translate-y-1/2' : 'left-3 top-full mt-1.5'}
          `}
        >
          <p className="font-semibold flex items-center gap-1.5 text-status-warning-text">
            <Lock className="w-3 h-3" />
            {moduleLabel || item.label}
          </p>
          <p className="mt-0.5 text-ink-muted font-normal text-[10px]">Upgrade plan to unlock this module</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative group/nav">
      <NavLink
        to={item.to}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        aria-label={item.label}
        className={`
          relative flex items-center min-h-[38px] rounded-lg text-xs font-medium transition-all duration-150
          outline-none focus-visible:ring-2 focus-visible:ring-primary/40
          ${collapsed ? 'justify-center px-0 w-9 h-9 mx-auto' : 'px-3 py-2 gap-2.5'}
          ${
            active
              ? 'bg-primary/10 text-primary font-semibold ring-1 ring-primary/20 shadow-xs'
              : 'text-ink-muted hover:text-ink hover:bg-surface-subtle'
          }
        `}
      >
        {active && !collapsed && (
          <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-primary" />
        )}

        <Icon
          className={`w-4 h-4 flex-shrink-0 transition-all duration-150 ${
            active
              ? 'text-primary'
              : 'text-ink-muted/80 group-hover/nav:text-primary group-hover/nav:scale-105'
          }`}
        />
        {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      </NavLink>

      {/* Floating Tooltip in Collapsed Icon-Only Mode */}
      {collapsed && (
        <div className="pointer-events-none absolute left-full ml-2.5 top-1/2 -translate-y-1/2 z-50 hidden group-hover/nav:block group-focus-within/nav:block">
          <div className="rounded-lg bg-surface border border-line px-2.5 py-1.5 text-ink text-xs font-semibold shadow-pop whitespace-nowrap">
            <span>{item.label}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default NavItem;
