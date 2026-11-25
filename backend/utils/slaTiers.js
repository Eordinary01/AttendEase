/**
 * SLA Tier Definitions & Service Credit Calculation
 *
 * Contractual 99.9% Uptime Commitment (Standard Enterprise SLA):
 * - Monthly Total Minutes (30 days): 43,200 mins
 * - 99.9% allowable monthly downtime: 43.2 mins
 *
 * Breach Thresholds:
 * - Tier 1: > 4.32 mins (0.01% - 0.05% downtime)  -> 10% Service Credit
 * - Tier 2: > 21.6 mins (0.05% - 0.10% downtime)  -> 25% Service Credit
 * - Tier 3: > 43.2 mins (> 0.10% contractual breach) -> 50% Maximum Monthly Credit
 */

const SLA_TIERS = [
  { minDowntimeMinutes: 43.2, creditPercent: 50, label: '50% Maximum Monthly Credit' },
  { minDowntimeMinutes: 21.6, creditPercent: 25, label: '25% Service Credit' },
  { minDowntimeMinutes: 4.32, creditPercent: 10, label: '10% Service Credit' },
];

/**
 * Calculates credit percentage and label based on downtime minutes.
 * Iterates in descending order to match the highest applicable tier first.
 *
 * @param {number} downtimeMinutes
 * @returns {{ creditPercent: number, creditLabel: string }}
 */
function calculateCredit(downtimeMinutes) {
  const minutes = Number(downtimeMinutes) || 0;

  for (const tier of SLA_TIERS) {
    if (minutes > tier.minDowntimeMinutes) {
      return {
        creditPercent: tier.creditPercent,
        creditLabel: tier.label,
      };
    }
  }

  return {
    creditPercent: 0,
    creditLabel: 'No Credit - SLA Met',
  };
}

module.exports = {
  SLA_TIERS,
  calculateCredit,
};
