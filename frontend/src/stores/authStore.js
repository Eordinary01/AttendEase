/**
 * Authentication & Session Reactive Store
 * Eliminates top-level context re-renders by providing granular slice selectors.
 */

import { create } from './createStore';

export const useAuthStore = create((set, get) => ({
  user: null,
  token: typeof localStorage !== 'undefined' ? localStorage.getItem('token') : null,
  role: typeof localStorage !== 'undefined' ? localStorage.getItem('role') : null,
  userId: typeof localStorage !== 'undefined' ? localStorage.getItem('userId') : null,
  userName: typeof localStorage !== 'undefined' ? localStorage.getItem('userName') : null,
  tenantId: typeof localStorage !== 'undefined' ? localStorage.getItem('tenantId') : null,
  isAuthenticated: Boolean(typeof localStorage !== 'undefined' && localStorage.getItem('token')),

  setAuth: ({ user, token, role, tenantId }) => {
    if (token) localStorage.setItem('token', token);
    if (role) localStorage.setItem('role', role);
    if (user?._id || user?.id) localStorage.setItem('userId', user._id || user.id);
    if (user?.name) localStorage.setItem('userName', user.name);
    if (tenantId) localStorage.setItem('tenantId', tenantId);

    set({
      user,
      token,
      role: role || user?.role,
      userId: user?._id || user?.id,
      userName: user?.name,
      tenantId: tenantId || user?.tenantId,
      isAuthenticated: Boolean(token),
    });
  },

  updateUser: (partialUser) => {
    set((state) => ({
      user: state.user ? { ...state.user, ...partialUser } : partialUser,
      userName: partialUser.name || state.userName,
    }));
  },

  clearAuth: () => {
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      localStorage.removeItem('userId');
      localStorage.removeItem('userName');
      localStorage.removeItem('tenantId');
    } catch {
      // ignore
    }

    set({
      user: null,
      token: null,
      role: null,
      userId: null,
      userName: null,
      tenantId: null,
      isAuthenticated: false,
    });
  },
}));

export default useAuthStore;
