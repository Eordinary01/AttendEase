/**
 * AttendEase Fee Default Risk Prediction Service
 * Calculates delinquency risk scores based on payment history and due dates.
 */

const Fee = require('../models/Fee');
const mongoose = require('mongoose');

/**
 * Calculate fee default risk score for a student or tenant
 * @param {Object} studentFeeRecord
 * @returns {{riskScore: number, riskLevel: 'LOW'|'MEDIUM'|'HIGH'|'CRITICAL', recommendedAction: string, factors: string[]}}
 */
function assessStudentFeeRisk(studentFeeRecord) {
  const factors = [];
  let score = 0; // 0 (lowest risk) to 100 (highest risk)

  const pendingAmount = studentFeeRecord.pendingAmount || studentFeeRecord.amountRemaining || 0;
  const dueDate = studentFeeRecord.dueDate ? new Date(studentFeeRecord.dueDate) : null;
  const now = new Date();

  // Factor 1: Overdue timeline
  if (dueDate && dueDate < now) {
    const daysOverdue = Math.floor((now - dueDate) / (24 * 60 * 60 * 1000));
    if (daysOverdue > 60) {
      score += 45;
      factors.push(`Fee payment is critically overdue by ${daysOverdue} days`);
    } else if (daysOverdue > 30) {
      score += 30;
      factors.push(`Fee payment is overdue by ${daysOverdue} days`);
    } else if (daysOverdue > 0) {
      score += 15;
      factors.push(`Fee payment is overdue by ${daysOverdue} days`);
    }
  }

  // Factor 2: High outstanding balance
  if (pendingAmount > 50000) {
    score += 25;
    factors.push('Outstanding balance exceeds 50,000 INR');
  } else if (pendingAmount > 20000) {
    score += 15;
    factors.push('Outstanding balance exceeds 20,000 INR');
  }

  // Factor 3: Past payment delay records
  if (studentFeeRecord.pastLateFeeCount && studentFeeRecord.pastLateFeeCount > 2) {
    score += 20;
    factors.push(`History of multiple late payments (${studentFeeRecord.pastLateFeeCount} times)`);
  }

  // Cap score between 0 and 100
  score = Math.min(100, Math.max(0, score));

  let riskLevel = 'LOW';
  let recommendedAction = 'STANDARD_SCHEDULE';

  if (score >= 70) {
    riskLevel = 'CRITICAL';
    recommendedAction = 'SCHEDULE_PARENT_COUNSELING';
  } else if (score >= 45) {
    riskLevel = 'HIGH';
    recommendedAction = 'SEND_URGENT_SMS_ALERT';
  } else if (score >= 25) {
    riskLevel = 'MEDIUM';
    recommendedAction = 'SEND_STANDARD_EMAIL_REMINDER';
  }

  return {
    riskScore: score,
    riskLevel,
    recommendedAction,
    factors
  };
}

/**
 * Evaluate fee risks across tenant students
 */
async function getTenantFeeRisks(tenantId) {
  const tId = new mongoose.Types.ObjectId(tenantId);
  const pendingFees = await Fee.find({
    tenantId: tId,
    status: { $in: ['pending', 'partially_paid', 'overdue'] }
  })
    .populate('studentId', 'name email rollNo')
    .limit(100)
    .lean();

  return pendingFees.map((fee) => {
    const assessment = assessStudentFeeRisk({
      pendingAmount: fee.amount - (fee.paidAmount || 0),
      dueDate: fee.dueDate,
      pastLateFeeCount: fee.lateFeeCount || 0
    });

    return {
      feeId: fee._id,
      student: fee.studentId,
      amount: fee.amount,
      balance: fee.amount - (fee.paidAmount || 0),
      dueDate: fee.dueDate,
      ...assessment
    };
  });
}

module.exports = {
  assessStudentFeeRisk,
  getTenantFeeRisks
};
