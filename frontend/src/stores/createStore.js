/**
 * Lightweight Concurrent-Safe Reactive Store Engine
 * Built on React 18's native useSyncExternalStore primitive.
 * Matches Zustand API with zero external dependencies and zero tearing.
 */

import { useSyncExternalStore } from 'react';

/**
 * Creates a reactive store hook
 * @param {Function} createState - (set, get, api) => state
 * @returns {Function} Hook with .getState(), .setState(), .subscribe()
 */
export const create = (createState) => {
  let state;
  const listeners = new Set();

  const setState = (partial, replace = false) => {
    const nextState = typeof partial === 'function' ? partial(state) : partial;
    if (!Object.is(nextState, state)) {
      const previousState = state;
      state = replace || typeof nextState !== 'object' || nextState === null
        ? nextState
        : Object.assign({}, state, nextState);
      listeners.forEach((listener) => listener(state, previousState));
    }
  };

  const getState = () => state;

  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const destroy = () => {
    listeners.clear();
  };

  const api = { setState, getState, subscribe, destroy };
  state = createState(setState, getState, api);

  const useStore = (selector = (s) => s) => {
    return useSyncExternalStore(
      subscribe,
      () => selector(state),
      () => selector(state)
    );
  };

  Object.assign(useStore, api);
  return useStore;
};

export default create;
