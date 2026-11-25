import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  PenSquare,
  ClipboardCheck,
  Calendar,
  Users,
  FileText,
  DollarSign,
  Building2,
  Package,
  Activity,
  Award,
  Menu,
  X,
} from 'lucide-react';
import NavItem from './NavItem';

const ROLE_PRIMARY_NAV = {
  super_admin: [
    { to: '/super-admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/super-admin/tenants', label: 'Tenants', icon: Building2 },
    { to: '/super-admin/plans', label: 'Plans', icon: Package },
    { to: '/super-admin/monitoring', label: 'Logs', icon: Activity },
  ],
  admin: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/students', label: 'Students', icon: Users, permission: 'students:read' },
    { to: '/admin/manage-teachers', label: 'Teachers', icon: Users },
    { to: '/reports', label: 'Reports', icon: ClipboardCheck, permission: 'reports:view' },
  ],
  teacher: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/attendance', label: 'Attendance', icon: PenSquare, permission: 'attendance:write' },
    { to: '/students', label: 'Students', icon: Users, permission: 'students:read' },
    { to: '/timetable', label: 'Timetable', icon: Calendar, module: 'timetable', permission: 'timetable:read' },
  ],
  student: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/attendance-history', label: 'Attendance', icon: ClipboardCheck },
    { to: '/exams', label: 'Exams', icon: FileText, module: 'examManagement', permission: 'exam:read' },
    { to: '/fees', label: 'My Fees', icon: DollarSign, module: 'financeManagement', permission: 'fee:read' },
  ],
  parent: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/attendance-history', label: 'Attendance', icon: ClipboardCheck },
    { to: '/exams/results', label: 'Results', icon: Award, module: 'examManagement', permission: 'exam:read' },
    { to: '/fees', label: 'My Fees', icon: DollarSign, module: 'financeManagement', permission: 'fee:read' },
  ],
};

export const BottomNav = ({
  role = 'student',
  groups = [],
  planModules,
  isModuleActive,
  moduleLabels = {},
  badges = {},
  can = () => true,
}) => {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const primaryItems = (ROLE_PRIMARY_NAV[role] || ROLE_PRIMARY_NAV.student).filter(
    (item) => !item.permission || can(item.permission)
  );

  const isActive = (to) => location.pathname === to || (to !== '/' && location.pathname.startsWith(to + '/'));

  const primaryUrls = new Set(primaryItems.map((i) => i.to));
  const secondaryGroups = groups
    .map((g) => ({
      ...g,
      items: (g.items || []).filter((item) => !primaryUrls.has(item.to)),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line text-ink pb-[env(safe-area-inset-bottom)] shadow-xs"
      >
        <div className="flex items-center justify-around h-14 px-1">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);

            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`
                  flex-1 flex flex-col items-center justify-center min-h-[40px] py-1 px-1 rounded transition-colors relative
                  outline-none focus-visible:ring-2 focus-visible:ring-primary
                  ${active ? 'text-primary font-semibold' : 'text-ink-muted hover:text-ink'}
                `}
              >
                {active && <span className="absolute top-0 inset-x-3 h-[2px] bg-primary rounded-full" />}
                {badges && badges[item.to] > 0 && (
                  <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-status-error-text text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
                    {badges[item.to] > 99 ? '99+' : badges[item.to]}
                  </span>
                )}
                <Icon className={`w-4 h-4 mb-0.5 transition-colors ${active ? 'text-primary' : 'text-ink-muted'}`} />
                <span className="text-[11px] truncate max-w-[64px]">{item.label}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`
              flex-1 flex flex-col items-center justify-center min-h-[40px] py-1 px-1 rounded text-ink-muted hover:text-ink transition-colors
              outline-none focus-visible:ring-2 focus-visible:ring-primary
              ${moreOpen ? 'text-primary font-semibold' : ''}
            `}
            aria-label="More navigation options"
          >
            <Menu className="w-4 h-4 mb-0.5" />
            <span className="text-[11px]">More</span>
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <div className="fixed inset-0 z-50 lg:hidden overflow-hidden">
            <motion.div
              className="fixed inset-0 bg-[#111827]/40 backdrop-blur-xs"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={() => setMoreOpen(false)}
              aria-hidden="true"
            />

            <div className="fixed inset-x-0 bottom-0 z-10 flex flex-col max-h-[80vh]">
              <motion.div
                className="w-full bg-surface border-t border-line rounded-t-panel p-4 shadow-xl overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 border-b border-line mb-3">
                  <h3 className="text-sm font-semibold text-ink">
                    Navigation Menu
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMoreOpen(false)}
                    className="p-1.5 rounded text-ink-muted hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-4">
                  {secondaryGroups.map((section) => (
                    <div key={section.group}>
                      <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        {section.group}
                      </p>
                      <div className="space-y-1">
                        {section.items
                          .filter((item) => !item.permission || can(item.permission))
                          .map((item) => {
                            const locked = Boolean(item.module) && planModules !== null && !isModuleActive(planModules, item.module);
                            const active = isActive(item.to);

                            return (
                              <NavItem
                                key={item.to}
                                item={item}
                                active={active}
                                locked={locked}
                                collapsed={false}
                                moduleLabel={moduleLabels[item.module]}
                                onClick={() => setMoreOpen(false)}
                              />
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export default BottomNav;
