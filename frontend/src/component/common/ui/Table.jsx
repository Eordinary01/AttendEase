import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import EmptyState from './EmptyState';
import Skeleton from './Skeleton';
import Button from './Button';

const Table = ({
  columns,
  data,
  loading = false,
  pagination,
  onPageChange,
  emptyMessage = 'No data found',
  emptyTitle = 'No Data Available',
  rowKey,
  dense = false,
  selectedId = null,
  onRowClick = null,
  caption,
  className = '',
  keyboardNav = true,
}) => {
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const handleKeyDown = (e) => {
    if (!keyboardNav || !data || data.length === 0) return;
    const targetTag = e.target?.tagName?.toLowerCase();
    if (targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select') return;

    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      setFocusedIndex((prev) => Math.min(data.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      setFocusedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      if (focusedIndex >= 0 && focusedIndex < data.length && onRowClick) {
        e.preventDefault();
        onRowClick(data[focusedIndex]);
      }
    }
  };

  if (loading) {
    return (
      <div className={`bg-surface rounded-xl border border-line/70 shadow-card overflow-hidden ${className}`}>
        <div className="p-5 space-y-3">
          <Skeleton rows={5} />
        </div>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className={`bg-surface rounded-xl border border-line/70 shadow-card overflow-hidden p-8 ${className}`}>
        <EmptyState title={emptyTitle} description={emptyMessage} />
      </div>
    );
  }

  return (
    <div
      tabIndex={onRowClick && keyboardNav ? 0 : undefined}
      onKeyDown={handleKeyDown}
      className={`bg-surface rounded-xl border border-line/70 shadow-card overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${className}`}
    >
      <div className="overflow-x-auto scrollbar-thin">
        <table
          className="w-full border-collapse"
          aria-rowcount={pagination ? pagination.total : data.length}
        >
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface-subtle/90 border-b border-line">
            <tr>
              {columns.map((col, idx) => {
                const isRight = col.numeric || col.align === 'right';
                const isCenter = col.align === 'center';
                const alignClass = isRight ? 'text-right' : isCenter ? 'text-center' : 'text-left';
                return (
                  <th
                    key={col.key || col.accessor || idx}
                    scope="col"
                    className={`h-9 px-4 text-[10px] font-bold text-ink-muted/80 uppercase tracking-wider whitespace-nowrap ${alignClass} ${col.className || ''}`}
                  >
                    {col.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {data.map((row, rowIdx) => {
              const key = rowKey ? row[rowKey] : row.id || row._id || rowIdx;
              const isSelected = selectedId && (row[rowKey] === selectedId || row.id === selectedId || row._id === selectedId);
              const isFocused = focusedIndex === rowIdx;
              return (
                <tr
                  key={key}
                  aria-rowindex={rowIdx + 1}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`
                    transition-colors duration-150
                    ${isFocused ? 'bg-primary/[0.08] ring-1 ring-primary/40' : isSelected ? 'bg-primary/10 border-l-4 border-l-primary' : 'hover:bg-primary/5'}
                    ${onRowClick ? 'cursor-pointer' : ''}
                  `}
                >
                  {columns.map((col, colIdx) => {
                    const isRight = col.numeric || col.align === 'right';
                    const isCenter = col.align === 'center';
                    const alignClass = isRight ? 'text-right' : isCenter ? 'text-center' : 'text-left';
                    const tnumClass = col.numeric || col.mono ? 'tnum font-mono' : '';
                    return (
                      <td
                        key={colIdx}
                        className={`px-4 ${dense ? 'py-2' : 'py-3'} whitespace-nowrap text-xs sm:text-sm text-ink ${alignClass} ${tnumClass} ${col.cellClassName || ''}`}
                      >
                        {col.accessor ? row[col.accessor] : col.cell ? col.cell(row) : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {onRowClick && keyboardNav && (
        <div aria-hidden="true" className="hidden sm:flex items-center justify-end px-4 py-1.5 bg-surface-subtle/40 border-t border-line/40 text-[10px] text-ink-muted/70 gap-2 font-mono">
          <span>Keyboard shortcuts:</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1 py-0.2 rounded bg-surface border border-line text-[9px] font-bold">J</kbd>
            <kbd className="px-1 py-0.2 rounded bg-surface border border-line text-[9px] font-bold">K</kbd>
            <span>navigate</span>
          </span>
          <span>&bull;</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1 py-0.2 rounded bg-surface border border-line text-[9px] font-bold">&crarr;</kbd>
            <span>select</span>
          </span>
        </div>
      )}

      {pagination && (pagination.pages > 1 || (pagination.totalPages && pagination.totalPages > 1)) && (() => {
        const currentPage = Number(pagination.current ?? pagination.page ?? 1) || 1;
        const totalPages = Number(pagination.pages ?? pagination.totalPages ?? 1) || 1;
        const totalRecords = pagination.total ?? pagination.totalCount ?? 0;

        return (
          <div className="flex items-center justify-between px-4 py-3 bg-surface-subtle/60 border-t border-line text-xs">
            <div className="font-semibold text-ink-muted">
              Page <span className="font-bold text-ink">{currentPage}</span> of{' '}
              <span className="font-bold text-ink">{totalPages}</span>
              {totalRecords > 0 && <span> ({totalRecords} records)</span>}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
                aria-label="Previous Page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => onPageChange(currentPage + 1)}
                aria-label="Next Page"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default Table;
