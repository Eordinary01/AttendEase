import React, { useMemo, useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu as MenuIcon, PanelLeftClose, PanelLeft, Search, ChevronRight, Sun, Moon } from 'lucide-react';
import UserMenu from './UserMenu';
import NotificationBell from './NotificationBell';
import Breadcrumb from './ui/Breadcrumb';

export const Topbar = ({
  onMenuClick,
  onCollapseClick,
  collapsed = false,
  onCommandClick,
  displayName,
  userAvatar,
  role,
  roleLabel,
  onLogout,
  groups = [],
}) => {
  const location = useLocation();
  const [isDark, setIsDark] = useState(() => {
    if (typeof window !== 'undefined') {
      return document.documentElement.classList.contains('dark') || localStorage.getItem('theme') === 'dark';
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark((prev) => !prev);

  const breadcrumb = useMemo(() => {
    const path = location.pathname;
    let foundGroup = null;
    let foundItem = null;

    for (const section of groups) {
      for (const item of section.items || []) {
        if (item.to === path || (item.to !== '/' && path.startsWith(item.to + '/'))) {
          foundGroup = section.group;
          foundItem = item.label;
          break;
        }
      }
      if (foundItem) break;
    }

    if (!foundItem) {
      if (path === '/profile') return { group: 'Account', item: 'My Profile' };
      if (path.startsWith('/super-admin/leads')) return { group: 'Platform', item: 'Inbound Inquiries' };
      return null;
    }
    return { group: foundGroup, item: foundItem };
  }, [location.pathname, groups]);

  return (
    <header className="sticky top-0 z-30 bg-surface/85 backdrop-blur-md border-b border-line/60 flex flex-col shrink-0 transition-colors">
      {/* Institutional Accent Roofline Strip */}
      <div className="w-full h-[2px] bg-gradient-to-r from-primary via-primary-light to-secondary/80 shrink-0" />

      <div className="h-16 flex items-center justify-between px-4 sm:px-6 shrink-0 gap-3">
        {/* Left Area: Toggles & Modern Breadcrumb Trail */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            aria-label="Open navigation menu"
          >
            <MenuIcon className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onCollapseClick}
            className="hidden lg:flex p-2 rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>

          {breadcrumb && (
            <div className="hidden sm:block">
              <Breadcrumb
                items={[
                  { label: breadcrumb.group },
                  { label: breadcrumb.item },
                ]}
              />
            </div>
          )}
        </div>

        {/* Right Area: Command Palette Pill, Theme Toggle & User Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCommandClick}
            aria-label="Open command palette search"
            className="p-2 sm:px-3 h-8 w-8 sm:w-auto flex items-center justify-center sm:justify-start gap-2.5 rounded-lg bg-surface-subtle/70 hover:bg-surface hover:border-primary/40 border border-line/80 text-xs text-ink-muted hover:text-ink transition-all duration-150 shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <Search className="w-3.5 h-3.5 text-ink-muted/80 shrink-0" />
            <span className="hidden md:inline font-medium text-ink-muted">Quick Search...</span>
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-ink-muted/90 bg-surface rounded-md border border-line/80 shadow-xs">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 h-8 w-8 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle border border-line/80 transition-all focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-ink-muted" />}
          </button>

          <NotificationBell role={role} />

          <UserMenu
            displayName={displayName}
            userAvatar={userAvatar}
            role={role}
            roleLabel={roleLabel}
            onLogout={onLogout}
          />
        </div>
      </div>
    </header>
  );
};

export default Topbar;
