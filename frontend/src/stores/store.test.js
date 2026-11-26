import { renderHook, act } from '@testing-library/react';
import { useAuthStore } from './authStore';
import { useUiStore } from './uiStore';

describe('Frontend Reactive Stores', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearAuth();
    useUiStore.getState().closeModal();
  });

  test('useAuthStore sets and clears auth state', () => {
    const { result } = renderHook(() => useAuthStore());

    expect(result.current.isAuthenticated).toBe(false);

    act(() => {
      result.current.setAuth({
        user: { _id: 'u123', name: 'Dr. Jane Doe', role: 'admin' },
        token: 'fake-jwt-token',
        role: 'admin',
        tenantId: 't456',
      });
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.userName).toBe('Dr. Jane Doe');
    expect(localStorage.getItem('token')).toBe('fake-jwt-token');

    act(() => {
      result.current.clearAuth();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
  });

  test('useUiStore handles modals and sidebar toggles', () => {
    const { result } = renderHook(() => useUiStore());

    expect(result.current.isSidebarOpen).toBe(false);
    expect(result.current.activeModal).toBeNull();

    act(() => {
      result.current.toggleSidebar();
    });
    expect(result.current.isSidebarOpen).toBe(true);

    act(() => {
      result.current.openModal('STUDENT_DIRECTORY', { section: 'A' });
    });
    expect(result.current.activeModal).toBe('STUDENT_DIRECTORY');
    expect(result.current.modalProps.section).toBe('A');

    act(() => {
      result.current.closeModal();
    });
    expect(result.current.activeModal).toBeNull();
  });
});
