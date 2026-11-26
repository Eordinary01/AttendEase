/**
 * AttendEase Optimistic UI Execution Utility
 * Immediately commits optimistic changes to local state, handles async server action,
 * and automatically rolls back if the network call rejects.
 */

/**
 * Execute an optimistic action with guaranteed rollback on failure
 * @param {Function} applyOptimistic - Function that updates local state immediately
 * @param {Function} performServerAction - Async network/API call
 * @param {Function} rollback - Function to restore previous state snapshot if rejected
 * @param {Object} [options]
 * @param {Function} [options.onError] - Optional callback receiving the error
 * @returns {Promise<any>}
 */
export async function executeOptimistic(
  applyOptimistic,
  performServerAction,
  rollback,
  options = {}
) {
  // 1. Immediately apply optimistic mutation
  try {
    applyOptimistic();
  } catch (syncErr) {
    console.error('Optimistic state update failed synchronously', syncErr);
  }

  // 2. Perform async server operation
  try {
    const serverResult = await performServerAction();
    return serverResult;
  } catch (error) {
    // 3. Roll back on rejection
    if (typeof rollback === 'function') {
      try {
        rollback();
      } catch (rollbackErr) {
        console.error('Failed to rollback optimistic state', rollbackErr);
      }
    }

    if (typeof options.onError === 'function') {
      options.onError(error);
    }
    throw error;
  }
}
