import React, { createContext, useContext } from 'react';

const TabsContext = createContext({
  activeTab: '',
  onChange: () => {},
  variant: 'underline',
});

export const Tabs = ({
  value,
  onChange,
  children,
  variant = 'underline',
  className = '',
}) => {
  return (
    <TabsContext.Provider value={{ activeTab: value, onChange, variant }}>
      <div className={`w-full ${className}`}>{children}</div>
    </TabsContext.Provider>
  );
};

export const TabList = ({ children, className = '' }) => {
  return (
    <div
      role="tablist"
      className={`flex items-center gap-1 border-b border-line overflow-x-auto scrollbar-thin ${className}`}
    >
      {children}
    </div>
  );
};

export const Tab = ({
  value,
  children,
  icon: Icon,
  disabled = false,
  className = '',
}) => {
  const { activeTab, onChange, variant } = useContext(TabsContext);
  const isActive = activeTab === value;

  const baseStyle =
    'inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

  const variantStyles = {
    underline: isActive
      ? 'border-b-2 border-primary text-primary font-bold'
      : 'text-ink-muted hover:text-ink border-b-2 border-transparent',
    pills: isActive
      ? 'bg-primary text-on-primary rounded-xl shadow-xs'
      : 'text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-xl',
    enclosed: isActive
      ? 'bg-surface border-t border-x border-line text-primary rounded-t-xl'
      : 'text-ink-muted hover:text-ink border-b border-line',
  };

  return (
    <button
      role="tab"
      type="button"
      disabled={disabled}
      aria-selected={isActive}
      onClick={() => !disabled && onChange(value)}
      className={`
        ${baseStyle}
        ${variantStyles[variant] || variantStyles.underline}
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}
        ${className}
      `}
    >
      {Icon && <Icon className="w-4 h-4 flex-shrink-0" />}
      <span>{children}</span>
    </button>
  );
};

export const TabPanel = ({ value, children, className = '' }) => {
  const { activeTab } = useContext(TabsContext);
  if (activeTab !== value) return null;

  return (
    <div role="tabpanel" className={`py-4 animate-in fade-in duration-150 ${className}`}>
      {children}
    </div>
  );
};

export default Tabs;
