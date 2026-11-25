import React, { useState } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import Skeleton from './Skeleton';
import EmptyState from './EmptyState';
import Button from './Button';

export const DataGrid = ({
  columns = [],
  data = [],
  loading = false,
  pagination,
  onPageChange,
  emptyMessage = 'No records found',
  emptyTitle = 'No Data Available',
  rowKey = '_id',
  dense = false,
  striped = false,
  stickyHeader = false,
  selectable = false,
  selected = [],
  onSelectionChange,
  sortable = true,
  onRowClick,
  className = '',
}) => {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const handleSort = (colKey) => {
    if (!sortable) return;
    setSortConfig((prev) => {
      if (prev.key === colKey) {
        if (prev.direction === 'asc') return { key: colKey, direction: 'desc' };
        return { key: null, direction: 'asc' };
      }
      return { key: colKey, direction: 'asc' };
    });
  };

  const handleSelectAll = (e) => {
    if (!onSelectionChange) return;
    if (e.target.checked) {
      onSelectionChange(data.map((row, idx) => (typeof rowKey === 'function' ? rowKey(row) : row[rowKey] || row.id || idx)));
    } else {
      onSelectionChange([]);
    }
  };

  const handleSelectRow = (id, e) => {
    e.stopPropagation();
    if (!onSelectionChange) return;
    if (selected.includes(id)) {
      onSelectionChange(selected.filter((item) => item !== id));
    } else {
      onSelectionChange([...selected, id]);
    }
  };

  const sortedData = React.useMemo(() => {
    if (!sortConfig.key) return data;
    const targetCol = columns.find((c, idx) => (c.key || c.accessor || idx) === sortConfig.key);
    return [...data].sort((a, b) => {
      const aVal = targetCol?.sortValue ? targetCol.sortValue(a) : a[sortConfig.key];
      const bVal = targetCol?.sortValue ? targetCol.sortValue(b) : b[sortConfig.key];
      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      const compare = aVal < bVal ? -1 : 1;
      return sortConfig.direction === 'asc' ? compare : -compare;
    });
  }, [data, sortConfig, columns]);

  const allSelected = data.length > 0 && selected.length === data.length;

  if (loading) {
    return (
      <div className={`bg-surface rounded-2xl border border-line/70 shadow-card overflow-hidden p-6 ${className}`}>
        <Skeleton rows={6} />
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className={`bg-surface rounded-2xl border border-line/70 shadow-card overflow-hidden p-8 ${className}`}>
        <EmptyState title={emptyTitle} description={emptyMessage} />
      </div>
    );
  }

  return (
    <div className={`bg-surface rounded-2xl border border-line/70 shadow-card overflow-hidden ${className}`}>
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full border-collapse">
          <thead
            className={`
              bg-surface-subtle/90 border-b border-line text-[10px] font-bold text-ink-muted uppercase tracking-wider
              ${stickyHeader ? 'sticky top-0 z-10 backdrop-blur-sm' : ''}
            `}
          >
            <tr>
              {selectable && (
                <th scope="col" className="w-10 px-4 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={handleSelectAll}
                    aria-label="Select all rows"
                    className="rounded border-line text-primary focus:ring-primary h-4 w-4"
                  />
                </th>
              )}
              {columns.map((col, idx) => {
                const key = col.key || col.accessor || idx;
                const isSorted = sortConfig.key === key;
                const isRight = col.numeric || col.align === 'right';
                const isCenter = col.align === 'center';
                const alignClass = isRight ? 'text-right' : isCenter ? 'text-center' : 'text-left';

                return (
                  <th
                    key={key}
                    scope="col"
                    onClick={() => col.sortable !== false && handleSort(key)}
                    className={`
                      px-4 py-3 whitespace-nowrap select-none
                      ${alignClass}
                      ${col.sortable !== false && sortable ? 'cursor-pointer hover:text-ink' : ''}
                      ${col.className || ''}
                    `}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{col.header}</span>
                      {col.sortable !== false && sortable && (
                        <span className="text-ink-muted/60 inline-flex flex-col">
                          {isSorted && sortConfig.direction === 'asc' ? (
                            <ChevronUp className="w-3.5 h-3.5 text-primary" />
                          ) : isSorted && sortConfig.direction === 'desc' ? (
                            <ChevronDown className="w-3.5 h-3.5 text-primary" />
                          ) : (
                            <ChevronDown className="w-3 h-3 opacity-40" />
                          )}
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-line/60">
            {sortedData.map((row, rowIdx) => {
              const id = typeof rowKey === 'function' ? rowKey(row) : (row[rowKey] || row.id || rowIdx);
              const isSelected = selected.includes(id);

              return (
                <tr
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`
                    transition-colors duration-150
                    ${isSelected ? 'bg-primary/10 border-l-4 border-l-primary' : ''}
                    ${striped && rowIdx % 2 === 1 && !isSelected ? 'bg-surface-subtle/30' : ''}
                    ${onRowClick ? 'cursor-pointer hover:bg-primary/5' : 'hover:bg-surface-subtle/50'}
                  `}
                >
                  {selectable && (
                    <td className="w-10 px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => handleSelectRow(id, e)}
                        aria-label={`Select row ${rowIdx + 1}`}
                        className="rounded border-line text-primary focus:ring-primary h-4 w-4"
                      />
                    </td>
                  )}
                  {columns.map((col, colIdx) => {
                    const isRight = col.numeric || col.align === 'right';
                    const isCenter = col.align === 'center';
                    const alignClass = isRight ? 'text-right' : isCenter ? 'text-center' : 'text-left';
                    const tnumClass = col.numeric || col.mono ? 'tnum font-mono' : '';

                    return (
                      <td
                        key={colIdx}
                        className={`
                          px-4 ${dense ? 'py-2 text-xs' : 'py-3 text-xs sm:text-sm'} text-ink whitespace-nowrap
                          ${alignClass} ${tnumClass} ${col.cellClassName || ''}
                        `}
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

      {pagination && pagination.pages > 1 && (() => {
        const currentPage = pagination.current || pagination.page || 1;
        return (
          <div className="flex items-center justify-between px-4 py-3 bg-surface-subtle/60 border-t border-line text-xs">
            <div className="font-semibold text-ink-muted">
              Page <span className="font-bold text-ink">{currentPage}</span> of{' '}
              <span className="font-bold text-ink">{pagination.pages}</span> ({pagination.total} records)
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
                leftIcon={ChevronLeft}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= pagination.pages}
                onClick={() => onPageChange(currentPage + 1)}
                rightIcon={ChevronRight}
              >
                Next
              </Button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default DataGrid;
