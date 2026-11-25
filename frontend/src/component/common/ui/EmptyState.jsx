import React from 'react';
import { Inbox } from 'lucide-react';
import Button from './Button';

const EmptyState = ({
  title = 'No Data Available',
  description = 'Nothing here yet.',
  action,
  icon: IconComponent = Inbox,
  className = '',
}) => {
  const isElement = React.isValidElement(IconComponent);

  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-10 px-6 bg-surface-subtle/70 rounded-2xl border border-dashed border-line ${className}`}
    >
      <div className="w-12 h-12 rounded-2xl bg-surface text-ink-muted/80 border border-line flex items-center justify-center mb-3 shadow-xs">
        {isElement ? (
          IconComponent
        ) : typeof IconComponent === 'function' ? (
          <IconComponent className="w-6 h-6 text-ink-muted/80" />
        ) : (
          <Inbox className="w-6 h-6 text-ink-muted/80" />
        )}
      </div>
      <h3 className="text-sm font-bold text-ink mb-1">{title}</h3>
      {description && (
        <p className="text-xs text-ink-muted max-w-sm leading-relaxed">{description}</p>
      )}
      {action && (
        <div className="mt-3">
          {React.isValidElement(action) ? (
            action
          ) : action.label && action.onClick ? (
            <Button size="sm" variant="outline" onClick={action.onClick}>
              {action.label}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
