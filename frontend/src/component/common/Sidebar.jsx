import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap, Link2, LogOut, X, Check, Search } from 'lucide-react';
import NavGroup from './NavGroup';
import NavItem from './NavItem';
import api from '../../utils/api';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  admin: 'Administrator',
  teacher: 'Faculty',
  student: 'Student',
  parent: 'Guardian',
};

export const Sidebar = ({
  role = 'student',
  collapsed = false,
  mobileOpen = false,
  onMobileClose,
  tenantName = 'AttendEase',
  tenantLogo = null,
  tenantSubdomain = null,
  linkCopied = false,
  onCopyLoginLink,
  groups = [],
  planModules,
  isModuleActive,
  moduleLabels = {},
  can = () => true,
  isGroupCollapsed,
  onToggleGroup,
  onLogout,
}) => {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [navFilter, setNavFilter] = useState('');

  useEffect(() => {
    if (mobileOpen && onMobileClose) onMobileClose();
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onMobileClose) onMobileClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onMobileClose]);

  const isActive = (to) => location.pathname === to || (to !== '/' && location.pathname.startsWith(to + '/'));

  const renderNavContent = (isMobile = false) => {
    const isIconOnly = collapsed && !isMobile;

    return (
      <div className="flex flex-col h-full select-none bg-surface/95 backdrop-blur-md">
        {/* Institutional Identity Header */}
        <div className={`h-16 flex items-center border-b border-line/60 shrink-0 ${isIconOnly ? 'justify-center px-0' : 'justify-between px-4'}`}>
          <div className={`flex items-center gap-3 min-w-0 ${isIconOnly ? 'justify-center' : ''}`}>
            {tenantLogo ? (
              <img
                src={tenantLogo}
                alt="logo"
                className="w-9 h-9 rounded-xl object-cover shrink-0 border border-primary/30 ring-2 ring-primary/10 shadow-xs"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary-light flex items-center justify-center shrink-0 text-on-primary shadow-xs ring-2 ring-primary/15">
                <GraduationCap className="w-4 h-4" />
              </div>
            )}
            {!isIconOnly && (
              <div className="min-w-0">
                <p className="font-bold text-xs text-ink truncate leading-tight tracking-tight">{tenantName}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="inline-flex items-center px-1.5 py-0.2 rounded-full text-[9px] font-semibold bg-primary/10 text-primary border border-primary/20">
                    {ROLE_LABELS[role] || role}
                  </span>
                </div>
              </div>
            )}
          </div>

          {isMobile && (
            <button
              type="button"
              onClick={onMobileClose}
              className="p-1.5 rounded-lg text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Unique Subdomain Portal Quick-Link */}
        {tenantSubdomain && tenantSubdomain !== 'demo' && role !== 'super_admin' && (
          <div className={isIconOnly ? 'px-2 pt-2.5' : 'px-3 pt-3'}>
            <button
              type="button"
              onClick={onCopyLoginLink}
              title={`Copy unique campus link: ${window.location.origin}/login/${tenantSubdomain}`}
              className={`
                w-full flex items-center rounded-lg bg-surface-subtle/80 hover:bg-primary/10 border border-line hover:border-primary/30 text-ink hover:text-primary transition-all duration-150 text-left font-medium cursor-pointer
                ${isIconOnly ? 'justify-center h-8 px-0' : 'gap-2 px-2.5 py-1.5'}
              `}
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 text-primary shrink-0 stroke-[2.5]" />
              ) : (
                <Link2 className="w-3.5 h-3.5 text-ink-muted/80 shrink-0" />
              )}
              {!isIconOnly && (
                <span className="text-[11px] truncate font-mono tnum text-ink-muted hover:text-primary">
                  {linkCopied ? 'Link copied!' : `portal/${tenantSubdomain}`}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Sidebar Quick-Filter (when expanded) */}
        {!isIconOnly && (
          <div className="px-3 pt-2.5">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-ink-faint absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Filter modules..."
                aria-label="Filter navigation modules"
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-surface-subtle/80 border border-line rounded-lg text-ink placeholder-ink-faint outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-colors"
              />
              {navFilter && (
                <button
                  type="button"
                  onClick={() => setNavFilter('')}
                  aria-label="Clear navigation filter"
                  className="absolute right-2 p-0.5 text-ink-faint hover:text-ink rounded cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Navigation Groups */}
        <nav
          aria-label="Sidebar Navigation"
          className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-3 scrollbar-thin scrollbar-thumb-line"
        >
          {groups.map((section) => {
            const q = navFilter.trim().toLowerCase();
            const filteredItems = (section.items || []).filter((item) => {
              if (item.permission) {
                const hasPerm = Array.isArray(item.permission)
                  ? item.permission.some((p) => can(p))
                  : can(item.permission);
                if (!hasPerm) return false;
              }
              if (!q) return true;
              const matchesLabel = item.label?.toLowerCase().includes(q);
              const matchesGroup = section.group?.toLowerCase().includes(q);
              const matchesKeywords =
                Array.isArray(item.keywords) &&
                item.keywords.some((k) => k.toLowerCase().includes(q));
              return matchesLabel || matchesGroup || matchesKeywords;
            });
            if (filteredItems.length === 0) return null;

            return (
              <NavGroup
                key={section.group}
                title={section.group}
                collapsed={isIconOnly}
                isGroupCollapsed={q ? false : isGroupCollapsed ? isGroupCollapsed(section.group) : false}
                onToggle={() => onToggleGroup && onToggleGroup(section.group)}
              >
                {filteredItems.map((item) => {
                  const locked =
                    Boolean(item.module) &&
                    planModules !== null &&
                    !isModuleActive(planModules, item.module);
                  const active = isActive(item.to);

                  return (
                    <NavItem
                      key={item.to}
                      item={item}
                      active={active}
                      locked={locked}
                      collapsed={isIconOnly}
                      moduleLabel={moduleLabels[item.module]}
                      onClick={isMobile ? onMobileClose : undefined}
                    />
                  );
                })}
              </NavGroup>
            );
          })}
        </nav>

        {/* Sign Out Footer */}
        <div className="border-t border-line/60 p-2.5 shrink-0 bg-surface/50">
          <button
            type="button"
            onClick={onLogout}
            title={isIconOnly ? 'Sign out' : undefined}
            aria-label="Sign out"
            className={`
              w-full flex items-center rounded-lg text-xs font-semibold text-status-error-text hover:bg-status-error-bg/60 border border-transparent hover:border-status-error-border/60 transition-all duration-150 cursor-pointer
              ${isIconOnly ? 'justify-center h-9 px-0' : 'gap-2.5 px-3 py-2'}
            `}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!isIconOnly && <span>Sign out</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile Drawer & Backdrop rendered in top-level body portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileOpen && (
              <div className="fixed inset-0 z-50 lg:hidden overflow-hidden">
                {/* Backdrop Scrim with dismiss */}
                <motion.div
                  key="mobile-sidebar-backdrop"
                  className="fixed inset-0 bg-ink/40 backdrop-blur-xs cursor-pointer"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
                  onClick={onMobileClose}
                  aria-hidden="true"
                />

                {/* Drawer Sliding Panel */}
                <motion.aside
                  key="mobile-sidebar-panel"
                  className="fixed inset-y-0 left-0 z-10 w-72 max-w-[85vw] bg-surface border-r border-line flex flex-col shadow-pop"
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  {renderNavContent(true)}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Desktop Sticky Sidebar (Smooth Width transition between w-64 and w-18) */}
      <aside
        className={`
          hidden lg:flex flex-col shrink-0 z-20 bg-surface border-r border-line/60 h-screen sticky top-0
          transition-[width] duration-200 ease-out shadow-xs
          ${collapsed ? 'w-20' : 'w-64'}
        `}
      >
        {renderNavContent(false)}
      </aside>
    </>
  );
};

export default Sidebar;
