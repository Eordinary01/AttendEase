import React from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * NavGroup — Modern Enterprise ERP Collapsible Navigation Section.
 * Features subtle typography, refined micro-animations, and clean separation.
 */
export const NavGroup = ({
  title,
  collapsed = false,
  isGroupCollapsed = false,
  onToggle,
  children,
}) => {
  if (collapsed) {
    return (
      <div className="py-2">
        <div className="border-t border-line/60 my-1 mx-2" />
        <div className="space-y-1">{children}</div>
      </div>
    );
  }

  return (
    <div className="space-y-1 pt-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!isGroupCollapsed}
        className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted/70 hover:text-ink hover:bg-surface-subtle/60 transition-colors rounded-md select-none outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <span className="truncate">{title}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-ink-muted/50 transition-transform duration-200 ease-out ${
            isGroupCollapsed ? '-rotate-90' : 'rotate-0'
          }`}
          aria-hidden="true"
        />
      </button>

      <div
        className={`grid transition-all duration-200 ease-out overflow-hidden ${
          isGroupCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
        }`}
      >
        <div className="min-h-0 space-y-0.5">{children}</div>
      </div>
    </div>
  );
};

export default NavGroup;
