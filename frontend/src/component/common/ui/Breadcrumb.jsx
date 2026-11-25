import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export const Breadcrumb = ({ items = [], className = '' }) => {
  if (!items || items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={`flex items-center text-xs ${className}`}>
      <ol className="flex items-center gap-1.5 flex-wrap">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const { label, to, icon: Icon } = item;

          return (
            <li key={to || label || index} className="inline-flex items-center gap-1.5">
              {index > 0 && (
                <ChevronRight className="w-3.5 h-3.5 text-ink-faint shrink-0" aria-hidden="true" />
              )}
              {isLast || !to ? (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className="font-semibold text-ink flex items-center gap-1.5 truncate max-w-[200px]"
                >
                  {Icon && <Icon className="w-3.5 h-3.5 text-ink-muted shrink-0" />}
                  <span className="truncate">{label}</span>
                </span>
              ) : (
                <Link
                  to={to}
                  className="text-ink-muted hover:text-primary transition-colors flex items-center gap-1.5 truncate max-w-[160px]"
                >
                  {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{label}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default Breadcrumb;
