/**
 * Subscription Proration Engine
 * Computes exact day-by-day unconsumed credit and net payable charges when an institution
 * upgrades or downgrades their AttendEase subscription tier mid-billing cycle.
 */

/**
 * Calculate proration adjustments on plan change
 *
 * @param {Object} params
 * @param {number} params.currentPlanPrice - Cost of currently active plan for the cycle (in INR)
 * @param {number} params.newPlanPrice - Cost of desired target plan for the cycle (in INR)
 * @param {Date|string} params.cycleStartDate - Start date of active billing cycle
 * @param {Date|string} params.cycleEndDate - End date of active billing cycle
 * @param {Date|string} [params.changeDate=Date.now()] - Date plan change takes effect
 * @returns {Object} Proration breakdown
 */
const calculateProration = (params) => {
  const {
    currentPlanPrice = 0,
    newPlanPrice = 0,
    cycleStartDate,
    cycleEndDate,
    changeDate = new Date(),
  } = params;

  const start = new Date(cycleStartDate);
  const end = new Date(cycleEndDate);
  const change = new Date(changeDate);

  if (isNaN(start.getTime()) || isNaN(end.getTime()) || isNaN(change.getTime())) {
    throw new Error('Invalid dates provided for proration calculation');
  }

  const msPerDay = 1000 * 60 * 60 * 24;
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay));
  const daysUsed = Math.max(0, Math.min(totalDays, Math.round((change.getTime() - start.getTime()) / msPerDay)));
  const daysRemaining = Math.max(0, totalDays - daysUsed);

  const dailyRate = currentPlanPrice / totalDays;
  const unconsumedCredit = Math.round(daysRemaining * dailyRate);

  const netPayable = Math.max(0, newPlanPrice - unconsumedCredit);
  const creditCarryForward = unconsumedCredit > newPlanPrice ? unconsumedCredit - newPlanPrice : 0;

  return {
    currentPlanPrice,
    newPlanPrice,
    totalDays,
    daysUsed,
    daysRemaining,
    dailyRate: Number(dailyRate.toFixed(2)),
    unconsumedCredit,
    netPayable,
    creditCarryForward,
    cycleStartDate: start.toISOString(),
    cycleEndDate: end.toISOString(),
    changeDate: change.toISOString(),
  };
};

module.exports = {
  calculateProration,
};
