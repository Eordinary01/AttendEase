import React, { useState } from 'react';
import { User } from 'lucide-react';

const sizeMap = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-xl',
};

const iconSizes = {
  xs: 'w-3 h-3',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
  xl: 'w-8 h-8',
};

const statusSizes = {
  xs: 'w-1.5 h-1.5',
  sm: 'w-2 h-2',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
  xl: 'w-3.5 h-3.5',
};

const colorPalette = [
  'bg-primary/10 text-primary border-primary/20',
  'bg-secondary/10 text-secondary border-secondary/20',
  'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  'bg-amber-500/10 text-amber-600 border-amber-500/20',
  'bg-rose-500/10 text-rose-600 border-rose-500/20',
  'bg-purple-500/10 text-purple-600 border-purple-500/20',
];

function getInitials(name = '') {
  if (!name) return '';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getColorForName(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colorPalette.length;
  return colorPalette[index];
}

export const Avatar = ({
  src,
  name = '',
  size = 'md',
  square = false,
  status,
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);
  const initials = getInitials(name);
  const colorClass = getColorForName(name);
  const shapeClass = square ? 'rounded-xl' : 'rounded-full';

  const statusColorMap = {
    online: 'bg-status-success-text ring-surface',
    offline: 'bg-ink-muted ring-surface',
    away: 'bg-status-warning-text ring-surface',
  };

  return (
    <div className={`relative inline-flex shrink-0 ${shapeClass} ${className}`}>
      {src && !hasError ? (
        <img
          src={src}
          alt={name || 'Avatar'}
          onError={() => setHasError(true)}
          className={`object-cover border border-line/60 shadow-xs ${sizeMap[size] || sizeMap.md} ${shapeClass}`}
        />
      ) : initials ? (
        <div
          className={`
            flex items-center justify-center font-bold border shadow-xs select-none
            ${sizeMap[size] || sizeMap.md}
            ${colorClass}
            ${shapeClass}
          `}
        >
          {initials}
        </div>
      ) : (
        <div
          className={`
            flex items-center justify-center bg-surface-subtle text-ink-muted border border-line shadow-xs
            ${sizeMap[size] || sizeMap.md}
            ${shapeClass}
          `}
        >
          <User className={iconSizes[size] || iconSizes.md} />
        </div>
      )}

      {status && statusColorMap[status] && (
        <span
          className={`
            absolute bottom-0 right-0 rounded-full ring-2 shadow-xs
            ${statusSizes[size] || statusSizes.md}
            ${statusColorMap[status]}
          `}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  );
};

export const AvatarGroup = ({ children, max = 4, size = 'md', className = '' }) => {
  const childrenArray = React.Children.toArray(children);
  const visibleAvatars = childrenArray.slice(0, max);
  const overflowCount = childrenArray.length - max;

  return (
    <div className={`flex items-center -space-x-2 overflow-hidden py-1 ${className}`}>
      {visibleAvatars.map((child, index) =>
        React.cloneElement(child, {
          key: index,
          size,
          className: `ring-2 ring-surface shadow-xs ${child.props.className || ''}`,
        })
      )}
      {overflowCount > 0 && (
        <div
          className={`
            flex items-center justify-center font-bold bg-surface-subtle text-ink-muted border border-line ring-2 ring-surface shadow-xs rounded-full select-none
            ${sizeMap[size] || sizeMap.md}
          `}
        >
          +{overflowCount}
        </div>
      )}
    </div>
  );
};

export default Avatar;
