/**
 * AttendEase Statistical AI Anomaly Detection Service
 * Analyzes attendance patterns to detect statistical outliers, proxy marking fraud,
 * and irregular absentee clusters.
 */

const Attendance = require('../models/Attendance');
const mongoose = require('mongoose');

/**
 * Calculate statistical standard deviation and mean
 */
function calculateStats(numbers) {
  if (!numbers || numbers.length === 0) return { mean: 0, stdDev: 0 };
  const mean = numbers.reduce((sum, val) => sum + val, 0) / numbers.length;
  const variance = numbers.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / numbers.length;
  return { mean, stdDev: Math.sqrt(variance) };
}

/**
 * Detect attendance anomalies for a given tenant and time range
 * @param {string|mongoose.Types.ObjectId} tenantId 
 * @param {Object} [options]
 * @param {number} [options.days=30]
 * @returns {Promise<Array<{type: string, severity: string, section: string, date: string, details: string, confidence: number}>>}
 */
async function detectAttendanceAnomalies(tenantId, options = {}) {
  const days = options.days || 30;
  const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const tId = new mongoose.Types.ObjectId(tenantId);

  // Group attendance sessions by date and section
  const sessions = await Attendance.aggregate([
    {
      $match: {
        tenantId: tId,
        date: { $gte: cutoffDate }
      }
    },
    {
      $group: {
        _id: {
          date: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
          section: "$section",
          classSessionId: "$classSessionId"
        },
        totalCount: { $sum: 1 },
        presentCount: { $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] } },
        absentCount: { $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] } },
        leaveCount: { $sum: { $cond: [{ $eq: ["$status", "leave"] }, 1, 0] } }
      }
    },
    { $sort: { "_id.date": 1 } }
  ]);

  if (sessions.length < 3) {
    return [];
  }

  // Calculate baseline absentee rates per section
  const sectionRates = {};
  sessions.forEach((s) => {
    const sec = s._id.section || 'General';
    if (!sectionRates[sec]) sectionRates[sec] = [];
    const absenteeRate = s.totalCount > 0 ? (s.absentCount / s.totalCount) * 100 : 0;
    sectionRates[sec].push(absenteeRate);
  });

  const anomalies = [];

  // Evaluate each section against its statistical distribution
  Object.keys(sectionRates).forEach((sec) => {
    const rates = sectionRates[sec];
    const { mean, stdDev } = calculateStats(rates);

    sessions
      .filter((s) => (s._id.section || 'General') === sec)
      .forEach((s) => {
        const rate = s.totalCount > 0 ? (s.absentCount / s.totalCount) * 100 : 0;
        const zScore = stdDev > 0 ? (rate - mean) / stdDev : 0;

        // Anomaly Type 1: High absentee spike (> 2.5 standard deviations)
        if (zScore >= 2.5 && rate > 30) {
          anomalies.push({
            type: 'ABSENTEE_SPIKE',
            severity: zScore >= 3.5 ? 'CRITICAL' : 'WARNING',
            section: sec,
            date: s._id.date,
            sessionId: s._id.classSessionId,
            details: `Unusually high absence rate (${rate.toFixed(1)}% vs section avg ${mean.toFixed(1)}%)`,
            confidence: Math.min(0.99, 0.7 + (zScore * 0.08)),
            zScore: parseFloat(zScore.toFixed(2))
          });
        }

        // Anomaly Type 2: Perfect 100% presence in large class with high historical absence
        if (s.totalCount >= 15 && rate === 0 && mean > 15) {
          anomalies.push({
            type: 'SUSPICIOUS_UNIFORM_ATTENDANCE',
            severity: 'WARNING',
            section: sec,
            date: s._id.date,
            sessionId: s._id.classSessionId,
            details: `100% presence recorded in class of ${s.totalCount} students where historical absence is ${mean.toFixed(1)}% (possible proxy marking)`,
            confidence: 0.85,
            zScore: 0
          });
        }
      });
  });

  return anomalies;
}

module.exports = {
  calculateStats,
  detectAttendanceAnomalies
};
