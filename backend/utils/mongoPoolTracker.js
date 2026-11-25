/**
 * MongoDB Connection Pool Monitor
 * Tracks active socket checkouts, checkout wait duration, and pool saturation.
 */

const { performance } = require('perf_hooks');

let activeCheckouts = 0;
let totalCreatedConnections = 0;
const pendingCheckOutTimes = [];
const recentCheckoutWaits = [];
let checkoutFailures = 0;

function calcPercentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function initMongoPoolTracker(client) {
  if (!client || !client.on) return;

  client.on('connectionCreated', () => {
    totalCreatedConnections++;
  });

  client.on('connectionClosed', () => {
    if (totalCreatedConnections > 0) totalCreatedConnections--;
  });

  client.on('connectionCheckOutStarted', () => {
    pendingCheckOutTimes.push(performance.now());
  });

  client.on('connectionCheckedOut', () => {
    activeCheckouts++;
    const startTime = pendingCheckOutTimes.shift();
    if (typeof startTime === 'number') {
      const wait = Math.max(0, performance.now() - startTime);
      recentCheckoutWaits.push(Math.round(wait * 100) / 100);
      if (recentCheckoutWaits.length > 20000) recentCheckoutWaits.shift();
    }
  });

  client.on('connectionCheckedIn', () => {
    if (activeCheckouts > 0) activeCheckouts--;
  });

  client.on('connectionCheckOutFailed', () => {
    checkoutFailures++;
    pendingCheckOutTimes.shift(); // Cleanly consume failed checkout from FIFO queue
  });
}

function getMongoPoolStats() {
  return {
    activeCheckouts,
    totalCreatedConnections,
    checkoutFailures,
    waitP50: calcPercentile(recentCheckoutWaits, 50),
    waitP90: calcPercentile(recentCheckoutWaits, 90),
    waitP95: calcPercentile(recentCheckoutWaits, 95),
    waitP99: calcPercentile(recentCheckoutWaits, 99),
  };
}

function resetMongoPoolStats() {
  pendingCheckOutTimes.length = 0;
  recentCheckoutWaits.length = 0;
  checkoutFailures = 0;
}

module.exports = {
  initMongoPoolTracker,
  getMongoPoolStats,
  resetMongoPoolStats,
};
