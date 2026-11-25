import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Clock, X, CornerDownLeft, Moon, RefreshCw, Users, Zap, Keyboard } from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { getInitialTheme, toggleTheme } from '../../utils/themeManager';
import api from '../../utils/api';

const RECENT_SEARCHES_KEY = 'attendease:recent-nav';

export const CommandPalette = ({
  open = false,
  onClose,
  groups = [],
}) => {
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [studentHits, setStudentHits] = useState([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const inputRef = useRef(null);
  const paletteRef = useRef(null);

  const userRole = typeof localStorage !== 'undefined' ? localStorage.getItem('role') : '';
  const canSearchStudents = userRole === 'admin' || userRole === 'teacher';

  // Quick actions always available inside CommandPalette
  const quickActions = useMemo(() => [
    {
      id: 'action-toggle-theme',
      type: 'action',
      label: 'Toggle Dark / Light Mode',
      group: 'Quick Action',
      icon: Moon,
      keywords: ['dark', 'light', 'theme', 'mode', 'appearance'],
      run: () => {
        const current = getInitialTheme();
        toggleTheme(current);
      },
    },
    {
      id: 'action-refresh',
      type: 'action',
      label: 'Refresh Current Page',
      group: 'Quick Action',
      icon: RefreshCw,
      keywords: ['reload', 'sync', 'refresh'],
      run: () => window.location.reload(),
    },
    {
      id: 'action-shortcuts',
      type: 'action',
      label: 'Keyboard Shortcuts Cheatsheet (?)',
      group: 'Quick Action',
      icon: Keyboard,
      keywords: ['keys', 'hotkeys', 'shortcuts', 'help', '?'],
      run: () => window.dispatchEvent(new Event('attendease:open-shortcuts')),
    },
  ], []);

  // Flatten all navigation items with groups
  const allItems = useMemo(() => {
    const list = [];
    groups.forEach((group) => {
      (group.items || []).forEach((item) => {
        list.push({ ...item, type: 'route', group: group.group });
      });
    });
    return [...list, ...quickActions];
  }, [groups, quickActions]);

  // Load recently visited pages (re-evaluated whenever palette opens)
  const recentPages = useMemo(() => {
    if (!open) return quickActions;
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      const paths = stored ? JSON.parse(stored) : [];
      const recents = paths
        .map((p) => allItems.find((item) => item.to === p))
        .filter(Boolean)
        .slice(0, 4);
      return recents.length > 0 ? [...recents, ...quickActions] : quickActions;
    } catch {
      return quickActions;
    }
  }, [allItems, quickActions, open]);

  // Debounced live student lookup for Admin / Teacher when typing >= 2 chars
  useEffect(() => {
    const q = query.trim();
    if (!open || !canSearchStudents || q.length < 2) {
      setStudentHits([]);
      setSearchingStudents(false);
      return;
    }

    let cancelled = false;
    setSearchingStudents(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/users/students/search?q=${encodeURIComponent(q)}&limit=5`, {
          skipToast: true,
          skipUpgradeModal: true,
        });
        if (!cancelled) {
          const rows = Array.isArray(res.data?.data) ? res.data.data : [];
          setStudentHits(
            rows.map((s) => ({
              id: `student-${s._id}`,
              type: 'student',
              label: s.name,
              group: `Student • ${s.rollNo || 'No Roll'}${s.section ? ` • Sec ${s.section}` : ''}`,
              icon: Users,
              to: `/students?search=${encodeURIComponent(s.rollNo || s.name)}`,
            }))
          );
        }
      } catch {
        if (!cancelled) setStudentHits([]);
      } finally {
        if (!cancelled) setSearchingStudents(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open, canSearchStudents]);

  // Filtered items based on search query with keyword & synonym matching
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const matched = allItems
      .filter((item) => {
        const matchesLabel = item.label?.toLowerCase().includes(q);
        const matchesGroup = item.group?.toLowerCase().includes(q);
        const matchesPath = item.to?.toLowerCase().includes(q);
        const matchesKeywords = Array.isArray(item.keywords) && item.keywords.some((k) => k.toLowerCase().includes(q));
        return matchesLabel || matchesGroup || matchesPath || matchesKeywords;
      })
      .sort((a, b) => {
        const aStarts = a.label?.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.label?.toLowerCase().startsWith(q) ? 1 : 0;
        return bStarts - aStarts;
      });
    return [...studentHits, ...matched];
  }, [allItems, query, studentHits]);

  const displayedItems = query.trim() ? filteredItems : recentPages;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, studentHits.length]);

  // Focus input and handle keyboard Escape
  useEffect(() => {
    if (!open) {
      setQuery('');
      setStudentHits([]);
      return;
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const handleSelect = (item) => {
    if (!item) return;
    if (item.type === 'action' && typeof item.run === 'function') {
      onClose?.();
      item.run();
      return;
    }
    if (item.type === 'route' && item.to) {
      try {
        const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
        const paths = stored ? JSON.parse(stored) : [];
        const next = [item.to, ...paths.filter((p) => p !== item.to)].slice(0, 10);
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    }
    onClose?.();
    if (item.to) {
      setTimeout(() => {
        navigate(item.to);
        if (item.type === 'student') {
          setTimeout(() => window.dispatchEvent(new Event('attendease:student-search')), 50);
        }
      }, 0);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev < displayedItems.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev > 0 ? prev - 1 : displayedItems.length - 1
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (displayedItems[selectedIndex]) {
        handleSelect(displayedItems[selectedIndex]);
      }
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 overflow-y-auto flex items-start justify-center p-4 sm:p-6 md:p-16">
          <motion.div
            key="command-palette-backdrop"
            className="fixed inset-0 bg-ink/40 backdrop-blur-sm cursor-pointer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.15 }}
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={paletteRef}
            key="command-palette-card"
            role="dialog"
            aria-modal="true"
            aria-label="Command search palette"
            tabIndex={-1}
            className="relative z-10 w-full max-w-xl transform rounded-2xl bg-surface border border-line shadow-pop overflow-hidden my-auto sm:my-0 text-left outline-none"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -10 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -10 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-[2.5px] w-full bg-gradient-to-r from-primary via-primary-light to-secondary shrink-0" />

            <div className="relative flex items-center px-4 border-b border-line">
              <Search className="w-5 h-5 text-ink-faint shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={canSearchStudents ? 'Search students, pages, or actions (e.g. dark mode)...' : 'Type a command or jump to page...'}
                className="w-full h-14 bg-transparent border-0 px-3 text-sm text-ink placeholder:text-ink-faint outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1 rounded-md text-ink-faint hover:text-ink transition-colors cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono text-ink-faint bg-background rounded border border-line">
                  ESC
                </kbd>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto p-2 divide-y divide-line/40">
              {displayedItems.length > 0 ? (
                <div>
                  {!query.trim() && (
                    <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-faint flex items-center gap-1.5">
                      <Clock className="w-3 h-3" /> Recent & Quick Actions
                    </p>
                  )}
                  <ul className="space-y-1">
                    {displayedItems.map((item, idx) => {
                      const Icon = item.icon || Zap;
                      const isSelected = idx === selectedIndex;

                      return (
                        <li
                          key={item.id || item.to}
                          onClick={() => handleSelect(item)}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          className={`
                            flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs transition-colors
                            ${isSelected ? 'bg-primary/10 text-primary font-semibold' : 'text-ink hover:bg-surface-subtle'}
                          `}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${isSelected ? 'text-primary' : 'text-ink-muted'}`}
                            />
                            <div className="min-w-0">
                              <p className="truncate">{item.label}</p>
                              {item.group && (
                                <p className="text-[10px] text-ink-muted/80 truncate">
                                  {item.group}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {item.type === 'action' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-subtle border border-line text-ink-muted font-mono">
                                Action
                              </span>
                            )}
                            {isSelected && (
                              <CornerDownLeft className="w-3.5 h-3.5 text-primary opacity-80" />
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-ink-muted">
                  {searchingStudents ? 'Searching students & commands...' : `No pages, students, or actions found matching "${query}".`}
                </div>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-line/60 bg-surface-subtle/60 flex items-center justify-between text-[11px] text-ink-muted shrink-0">
              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 font-mono text-[9px] bg-surface rounded border border-line">↑</kbd>
                  <kbd className="px-1.5 py-0.5 font-mono text-[9px] bg-surface rounded border border-line">↓</kbd>
                  to navigate
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 font-mono text-[9px] bg-surface rounded border border-line">↵</kbd>
                  to select
                </span>
              </div>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 font-mono text-[9px] bg-surface rounded border border-line">esc</kbd>
                to close
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default CommandPalette;
