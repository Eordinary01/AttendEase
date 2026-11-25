import React, { useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import Drawer from './Drawer';
import Button from './Button';

const FilterBar = ({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search records...',
  filters,
  actions,
  totalCount,
  countLabel = 'records',
  className = '',
}) => {
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  return (
    <>
      <div
        className={`
          px-4 py-2.5 bg-surface-subtle border-b border-line flex flex-col md:flex-row md:items-center justify-between gap-3
          ${className}
        `}
      >
        {/* Desktop View */}
        <div className="hidden md:flex flex-1 items-center gap-2.5 flex-wrap">
          {onSearchChange && (
            <div className="relative min-w-[200px] max-w-xs flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="
                  w-full h-7 pl-8 pr-3 text-xs bg-surface border border-line rounded-lg text-ink
                  placeholder:text-ink-faint hover:border-primary/40 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors
                "
              />
            </div>
          )}
          {filters && <div className="flex items-center gap-2 flex-wrap">{filters}</div>}
        </div>

        {/* Mobile View: Search + Filter Drawer Toggle */}
        <div className="md:hidden flex items-center gap-2 w-full">
          {onSearchChange && (
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="
                  w-full h-8 pl-8 pr-3 text-xs bg-surface border border-line rounded-lg text-ink
                  placeholder:text-ink-faint focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors
                "
              />
            </div>
          )}
          {filters && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={SlidersHorizontal}
              onClick={() => setFilterDrawerOpen(true)}
              className="shrink-0"
            >
              Filters
            </Button>
          )}
        </div>

        {/* Actions & Count */}
        <div className="flex items-center gap-3 justify-between md:justify-end">
          {totalCount !== undefined && totalCount !== null && (
            <span className="text-xs font-mono tnum text-ink-muted whitespace-nowrap">
              <strong className="text-ink font-semibold">{totalCount}</strong> {countLabel}
            </span>
          )}
          {actions && <div className="flex items-center gap-1.5">{actions}</div>}
        </div>
      </div>

      {/* Mobile Filters Drawer */}
      {filters && (
        <Drawer
          open={filterDrawerOpen}
          onClose={() => setFilterDrawerOpen(false)}
          side="bottom"
          title="Filter Records"
          footer={
            <Button
              variant="primary"
              size="sm"
              className="w-full justify-center"
              onClick={() => setFilterDrawerOpen(false)}
            >
              Apply Filters
            </Button>
          }
        >
          <div className="space-y-4 py-2">{filters}</div>
        </Drawer>
      )}
    </>
  );
};

export default FilterBar;
