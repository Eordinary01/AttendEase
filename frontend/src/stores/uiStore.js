/**
 * UI State Reactive Store
 * Manages modal visibility, mobile drawers, active toasts, and user preferences.
 */

import { create } from './createStore';

export const useUiStore = create((set, get) => ({
  isSidebarOpen: false,
  activeModal: null, // modal identifier string
  modalProps: {},
  themeMode: typeof localStorage !== 'undefined' ? localStorage.getItem('themeMode') || 'light' : 'light',

  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  setSidebarOpen: (isOpen) => set({ isSidebarOpen: isOpen }),

  openModal: (modalId, props = {}) => set({ activeModal: modalId, modalProps: props }),
  closeModal: () => set({ activeModal: null, modalProps: {} }),

  setThemeMode: (mode) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('themeMode', mode);
    }
    set({ themeMode: mode });
  },
}));

export default useUiStore;
