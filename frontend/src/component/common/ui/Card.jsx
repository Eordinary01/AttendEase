import React from 'react';
import { motion } from 'framer-motion';
import { hoverLift } from '../../../utils/motion';

const paddingClasses = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-6 sm:p-8',
  xl: 'p-8',
};

const Card = ({
  children,
  className = '',
  onClick,
  hoverable = false,
  padding = 'md',
  bordered = true,
  highlight = false,
  title,
  subtitle,
  icon: Icon,
  titleRight,
  actions,
}) => {
  const header = title ? (
    <div className="flex items-center justify-between gap-3 mb-5 pb-3 border-b border-line/40">
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0 shadow-xs">
            <Icon className="w-4 h-4" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink truncate leading-tight tracking-tight">{title}</h3>
          {subtitle && <p className="text-xs text-ink-muted truncate mt-0.5">{subtitle}</p>}
        </div>
        {titleRight}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  ) : null;

  return (
    <motion.div
      onClick={onClick}
      whileHover={hoverable ? hoverLift : undefined}
      className={`
        bg-surface rounded-2xl
        ${bordered ? (highlight ? 'border border-primary/50 ring-1 ring-primary/20 shadow-xs' : 'border border-line/70 shadow-card') : ''}
        ${paddingClasses[padding]}
        ${hoverable ? 'transition-all cursor-pointer hover:border-primary/40 hover:shadow-cardhover' : ''}
        ${className}
      `}
    >
      {header}
      {children}
    </motion.div>
  );
};

export default Card;
