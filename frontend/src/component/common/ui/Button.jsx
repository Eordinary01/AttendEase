import React from 'react';

const sizeStyles = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-xs sm:text-sm gap-2',
  lg: 'h-11 px-5 text-sm sm:text-base gap-2.5',
};

const variantStyles = {
  primary: 'bg-primary text-on-primary border border-primary/90 hover:bg-primary-hover active:bg-primary-active focus-visible:ring-primary shadow-xs hover:shadow-sm',
  secondary: 'bg-secondary text-on-secondary border border-secondary/90 hover:opacity-95 focus-visible:ring-secondary shadow-xs hover:shadow-sm',
  outline: 'bg-surface text-ink border border-line hover:bg-surface-subtle hover:border-primary/40 hover:text-primary active:bg-surface-alt focus-visible:ring-primary shadow-xs',
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-subtle hover:text-ink focus-visible:ring-primary',
  subtle: 'bg-primary/10 text-primary border border-primary/20 hover:bg-primary/15 active:bg-primary/20 focus-visible:ring-primary',
  danger: 'bg-status-error-text text-white border border-status-error-text/90 hover:opacity-95 focus-visible:ring-status-error-text shadow-xs',
  dangerSubtle: 'bg-status-error-bg text-status-error-text border border-status-error-border hover:bg-status-error-bg/80 focus-visible:ring-status-error-text',
};

const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  loading = false,
  disabled = false,
  type = 'button',
  ...props
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`
        inline-flex items-center justify-center rounded-lg font-semibold tracking-tight
        transition-all duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface
        disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 cursor-pointer select-none
        ${sizeStyles[size] || sizeStyles.md}
        ${variantStyles[variant] || variantStyles.primary}
        ${className}
      `}
      {...props}
    >
      {loading ? (
        <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      ) : LeftIcon ? (
        <LeftIcon className="w-4 h-4 flex-shrink-0" />
      ) : null}
      {children}
      {!loading && RightIcon ? <RightIcon className="w-4 h-4 flex-shrink-0" /> : null}
    </button>
  );
};

export default Button;
