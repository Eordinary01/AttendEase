import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  Search,
  X,
  ExternalLink,
  Clock,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Check,
  Link2,
  School,
  Trash2,
  GraduationCap,
  ChevronRight
} from 'lucide-react';
import api from '../../utils/api';
import {
  getActiveTenant,
  setActiveTenant,
  getRecentTenants,
  clearActiveTenant,
  getTenantLoginUrl
} from '../../utils/activeTenant';

export const CampusSwitcherModal = ({ isOpen, onClose, onSelectTenant, navigate: navigateProp }) => {
  const routerNavigate = useNavigate();
  const navigate = typeof navigateProp === 'function' ? navigateProp : routerNavigate;
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedSubdomain, setCopiedSubdomain] = useState(null);
  const [manualSubdomain, setManualSubdomain] = useState('');
  const [activeCampus, setActiveCampus] = useState(null);
  const [recentCampuses, setRecentCampuses] = useState([]);
  const searchInputRef = useRef(null);

  // Sync state on open
  useEffect(() => {
    if (isOpen) {
      setActiveCampus(getActiveTenant());
      setRecentCampuses(getRecentTenants());
      setSearchQuery('');
      setSearchResults([]);
      setManualSubdomain('');

      // Fetch initial default suggestions
      fetchTenants('');

      // Focus search input after modal renders
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 150);
    }
  }, [isOpen]);

  // Debounced search
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fetchTenants(searchQuery);
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery, isOpen]);

  const fetchTenants = async (query) => {
    setLoading(true);
    try {
      const q = (query || '').trim();
      const res = await api.get(`/landing/search-tenants${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      if (res.data?.success && Array.isArray(res.data?.data)) {
        setSearchResults(res.data.data);
      } else {
        setSearchResults([]);
      }
    } catch (err) {
      console.warn('Failed to search tenants:', err);
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (tenant) => {
    setActiveTenant(tenant);
    if (onSelectTenant) {
      onSelectTenant(tenant);
    }
    onClose();
    const targetUrl = tenant.loginUrl || getTenantLoginUrl(tenant.subdomain);
    if (typeof navigate === 'function') {
      navigate(targetUrl);
    } else {
      window.location.href = targetUrl;
    }
  };

  const handleClearCurrent = (e) => {
    e.stopPropagation();
    clearActiveTenant();
    setActiveCampus(null);
    setRecentCampuses(getRecentTenants());
  };

  const handleCopyLink = (e, subdomain) => {
    e.stopPropagation();
    const url = `${window.location.origin}/login/${subdomain}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url);
      setCopiedSubdomain(subdomain);
      setTimeout(() => setCopiedSubdomain(null), 2000);
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = manualSubdomain.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    handleSelect({
      subdomain: clean,
      name: clean.toUpperCase(),
      loginUrl: `/login/${clean}`
    });
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm transition-opacity"
        />

        {/* Modal Dialog */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 16 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-10 my-8 flex flex-col max-h-[88vh]"
        >
          {/* Header */}
          <div className="relative px-6 sm:px-8 pt-7 pb-5 border-b border-slate-100 bg-gradient-to-b from-slate-50/90 to-white">
            <button
              onClick={onClose}
              className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold w-fit mb-2.5 border border-indigo-100">
              <School className="w-3.5 h-3.5 text-indigo-600" />
              <span>Institutional Campus Finder</span>
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Access Your Institution Portal
            </h2>
            <p className="mt-1 text-slate-500 text-xs sm:text-sm">
              Search by university/school name or subdomain to jump straight to your dedicated portal.
            </p>

            {/* Search Input Bar */}
            <div className="mt-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search campus by name (e.g. Apex, DTU) or subdomain..."
                className="w-full pl-10 pr-9 py-2.5 bg-slate-100/90 border border-slate-200 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 rounded-xl text-sm text-slate-900 placeholder-slate-400 font-medium transition-all outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Modal Body */}
          <div className="p-6 sm:p-8 space-y-6 overflow-y-auto flex-1">
            {/* Active / Remembered Campus Banner (if exists and no search active) */}
            {activeCampus && !searchQuery && (
              <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 text-white shadow-lg shadow-indigo-950/20 border border-indigo-800/60 relative overflow-hidden group">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center flex-shrink-0 text-lg shadow-inner">
                      {activeCampus.logo ? (
                        <img src={activeCampus.logo} alt="" className="w-7 h-7 object-contain rounded-md" />
                      ) : (
                        <Building2 className="w-5 h-5 text-indigo-200" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1 font-mono">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          Currently Remembered Campus
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-white tracking-tight">
                        {activeCampus.name}
                      </h4>
                      <p className="text-xs text-indigo-200/90 font-mono">
                        {window.location.origin}/login/{activeCampus.subdomain}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={(e) => handleCopyLink(e, activeCampus.subdomain)}
                      className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/15 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
                      title="Copy Login Link"
                    >
                      {copiedSubdomain === activeCampus.subdomain ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={handleClearCurrent}
                      className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-white/10 rounded-lg transition"
                      title="Forget this campus"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleSelect(activeCampus)}
                      className="px-3.5 py-1.5 bg-indigo-500 hover:bg-indigo-400 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-600/30 transition active:scale-95"
                    >
                      <span>Open Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Recent Campuses Chips (if available and no active search) */}
            {!searchQuery && recentCampuses.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
                    Recent Campuses
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {recentCampuses.map((rc) => (
                    <div
                      key={rc.subdomain}
                      onClick={() => handleSelect(rc)}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200/90 bg-slate-50 hover:bg-white hover:border-indigo-300 hover:shadow-sm transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs flex-shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                          {rc.logo ? (
                            <img src={rc.logo} alt="" className="w-5 h-5 object-contain" />
                          ) : (
                            rc.name.charAt(0)
                          )}
                        </div>
                        <div className="truncate">
                          <p className="text-xs font-bold text-slate-800 truncate group-hover:text-indigo-600 transition-colors">
                            {rc.name}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            /login/{rc.subdomain}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Institution Search Results / Suggestions */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 font-mono">
                  {searchQuery ? `Search Results (${searchResults.length})` : 'Available Institutions'}
                </span>
                {loading && (
                  <span className="text-xs text-indigo-600 font-medium animate-pulse">
                    Searching...
                  </span>
                )}
              </div>

              {searchResults.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {searchResults.map((item) => (
                    <div
                      key={item.id || item.subdomain}
                      onClick={() => handleSelect(item)}
                      className="flex items-center justify-between p-3 sm:p-3.5 rounded-xl border border-slate-200 hover:border-indigo-400 bg-white hover:bg-indigo-50/40 transition-all cursor-pointer group shadow-sm hover:shadow"
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm text-white flex-shrink-0 shadow-sm"
                          style={{
                            backgroundColor: item.primaryColor || '#6366f1'
                          }}
                        >
                          {item.logo ? (
                            <img src={item.logo} alt="" className="w-6 h-6 object-contain rounded" />
                          ) : (
                            item.name.charAt(0)
                          )}
                        </div>
                        <div className="truncate">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors truncate">
                              {item.name}
                            </h4>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {item.subdomain}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 font-mono mt-0.5">
                            {window.location.origin}/login/{item.subdomain}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          onClick={(e) => handleCopyLink(e, item.subdomain)}
                          className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition"
                          title="Copy Link"
                        >
                          {copiedSubdomain === item.subdomain ? (
                            <Check className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <Link2 className="w-4 h-4" />
                          )}
                        </button>
                        <div className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 group-hover:bg-indigo-600 text-slate-700 group-hover:text-white rounded-lg text-xs font-semibold transition-all">
                          <span>Enter</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <School className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700">No matching campus found</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Check your spelling or enter your institution's custom subdomain below.
                  </p>
                </div>
              )}
            </div>

            {/* Direct Subdomain Entry Form */}
            <form onSubmit={handleManualSubmit} className="pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 font-mono">
                Direct Portal Jump
              </label>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex items-center bg-slate-100 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 font-mono focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
                  <span className="text-slate-400 mr-1 select-none">/login/</span>
                  <input
                    type="text"
                    value={manualSubdomain}
                    onChange={(e) => setManualSubdomain(e.target.value)}
                    placeholder="your-subdomain"
                    className="w-full bg-transparent outline-none font-bold text-slate-900 placeholder:font-normal placeholder-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!manualSubdomain.trim()}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <span>Go</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>

          {/* Footer Bar */}
          <div className="px-6 sm:px-8 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Dedicated tenant database partition with zero data leakage.</span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  onClose();
                  navigate('/login');
                }}
                className="text-slate-600 hover:text-indigo-600 font-medium underline"
              >
                SuperAdmin Login
              </button>
              <span>•</span>
              <button
                onClick={() => {
                  onClose();
                  navigate('/register/tenant');
                }}
                className="text-indigo-600 hover:text-indigo-700 font-bold"
              >
                Register New Campus
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default CampusSwitcherModal;
