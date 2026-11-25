// src/components/Admin/common/Table.jsx
import React from 'react';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { motion } from 'framer-motion';

const Table = ({
  columns,
  data,
  loading = false,
  pagination,
  onPageChange,
  emptyMessage = "No data found"
}) => {
  if (loading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="h-16 bg-surface-subtle rounded-2xl animate-pulse" />
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="text-center py-16 bg-surface-subtle rounded-3xl border border-line flex flex-col items-center justify-center">
        <div className="w-16 h-16 bg-surface rounded-full shadow-sm flex items-center justify-center mb-4">
          <Inbox className="w-8 h-8 text-ink-soft" />
        </div>
        <h3 className="text-lg font-semibold text-ink mb-1">No Data Available</h3>
        <p className="text-ink-soft font-medium">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-2xl shadow-sm border border-line overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-surface-subtle border-b border-line">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  className="px-6 py-4 text-left text-xs font-bold text-ink-soft uppercase tracking-wider"
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {data.map((row, rowIdx) => (
              <motion.tr
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: rowIdx * 0.05 }}
                key={rowIdx}
                className="hover:bg-surface-subtle transition-colors group"
              >
                {columns.map((col, colIdx) => (
                  <td key={colIdx} className="px-6 py-4 whitespace-nowrap text-sm text-ink-muted font-medium">
                    {col.accessor ? row[col.accessor] : col.cell(row)}
                  </td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between px-6 py-4 bg-surface-subtle border-t border-line">
          <div className="text-sm font-medium text-ink-soft">
            Showing <span className="text-ink">{((pagination.page - 1) * pagination.limit) + 1}</span> to{' '}
            <span className="text-ink">{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of{' '}
            <span className="text-ink">{pagination.total}</span> results
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onPageChange(pagination.page - 1)}
              disabled={pagination.page === 1}
              className="p-2 rounded-lg bg-surface border border-line text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onPageChange(pagination.page + 1)}
              disabled={pagination.page === pagination.pages}
              className="p-2 rounded-lg bg-surface border border-line text-ink-muted hover:bg-surface-subtle hover:text-ink disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Table;