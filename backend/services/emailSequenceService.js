// backend/services/emailSequenceService.js
// Multi-step Automated Sequencing & Communications Engine
const mongoose = require('mongoose');
const EmailSequence = require('../models/EmailSequence');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Fee = require('../models/Fee');
const { sendMail } = require('../utils/emailService');
const logger = require('../utils/logger');

class EmailSequenceService {
  /**
   * List all sequences for a tenant
   */
  async listSequences(tenantId) {
    return EmailSequence.find({ tenantId })
      .select('-enrollments')
      .sort({ createdAt: -1 })
      .lean();
  }

  /**
   * Get single sequence with full funnel analytics
   */
  async getSequenceById(tenantId, sequenceId) {
    const sequence = await EmailSequence.findOne({ _id: sequenceId, tenantId }).lean();
    if (!sequence) {
      throw new Error('Email sequence not found');
    }

    // Calculate step funnel metrics
    const stepFunnel = (sequence.steps || []).map((step) => {
      let sentCount = 0;
      let deliveredCount = 0;
      let failedCount = 0;

      (sequence.enrollments || []).forEach((enr) => {
        const stepLog = (enr.stepHistory || []).find((h) => h.stepNumber === step.stepNumber);
        if (stepLog) {
          sentCount += 1;
          if (stepLog.status === 'delivered' || stepLog.status === 'sent') deliveredCount += 1;
          if (stepLog.status === 'failed') failedCount += 1;
        }
      });

      return {
        stepNumber: step.stepNumber,
        subject: step.subject,
        channel: step.channel,
        delayDays: step.delayDays,
        sent: sentCount,
        delivered: deliveredCount,
        failed: failedCount,
      };
    });

    return {
      ...sequence,
      stepFunnel,
      activeEnrollmentsCount: (sequence.enrollments || []).filter((e) => e.status === 'in_progress' || e.status === 'pending').length,
      completedEnrollmentsCount: (sequence.enrollments || []).filter((e) => e.status === 'completed').length,
    };
  }

  /**
   * Create new sequence
   */
  async createSequence(tenantId, userId, data) {
    const { name, description, triggerType, triggerConditions, channel, steps } = data;

    // Validate and number steps
    const formattedSteps = (steps || []).map((step, idx) => ({
      ...step,
      stepNumber: idx + 1,
    }));

    const sequence = new EmailSequence({
      tenantId,
      name,
      description,
      triggerType: triggerType || 'manual',
      triggerConditions: triggerConditions || {},
      channel: channel || 'email',
      steps: formattedSteps,
      createdBy: userId,
    });

    await sequence.save();
    return sequence;
  }

  /**
   * Update existing sequence
   */
  async updateSequence(tenantId, sequenceId, data) {
    const sequence = await EmailSequence.findOne({ _id: sequenceId, tenantId });
    if (!sequence) {
      throw new Error('Email sequence not found');
    }

    if (data.name !== undefined) sequence.name = data.name;
    if (data.description !== undefined) sequence.description = data.description;
    if (data.triggerType !== undefined) sequence.triggerType = data.triggerType;
    if (data.triggerConditions !== undefined) sequence.triggerConditions = data.triggerConditions;
    if (data.isActive !== undefined) sequence.isActive = data.isActive;
    if (data.channel !== undefined) sequence.channel = data.channel;

    if (Array.isArray(data.steps)) {
      sequence.steps = data.steps.map((step, idx) => ({
        ...step,
        stepNumber: idx + 1,
      }));
    }

    await sequence.save();
    return sequence;
  }

  /**
   * Delete sequence
   */
  async deleteSequence(tenantId, sequenceId) {
    const res = await EmailSequence.deleteOne({ _id: sequenceId, tenantId });
    return res.deletedCount > 0;
  }

  /**
   * Enroll a recipient into a sequence
   */
  async enrollRecipient(tenantId, sequenceId, { email, name, userId, metadata = {} }) {
    const sequence = await EmailSequence.findOne({ _id: sequenceId, tenantId });
    if (!sequence) {
      throw new Error('Sequence not found');
    }

    // Check if recipient is already active in sequence
    const existingIndex = sequence.enrollments.findIndex(
      (e) => e.recipientEmail.toLowerCase() === email.toLowerCase() && ['pending', 'in_progress'].includes(e.status)
    );
    if (existingIndex !== -1) {
      return { enrolled: false, reason: 'Recipient already enrolled' };
    }

    const firstStep = sequence.steps[0];
    const initialDelayMs = firstStep ? ((firstStep.delayDays || 0) * 86400000 + (firstStep.delayHours || 0) * 3600000) : 0;
    const nextExecutionAt = new Date(Date.now() + initialDelayMs);

    sequence.enrollments.push({
      recipientEmail: email,
      recipientName: name || '',
      recipientId: userId || null,
      currentStep: 0,
      status: 'pending',
      enrolledAt: new Date(),
      nextExecutionAt,
      metadata: new Map(Object.entries(metadata || {})),
      stepHistory: [],
    });

    sequence.stats.totalEnrolled += 1;
    await sequence.save();

    return { enrolled: true, nextExecutionAt };
  }

  /**
   * Helper: Interpolate variables in string template
   */
  interpolateTemplate(template, vars = {}) {
    if (!template) return '';
    return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
      return vars[key] !== undefined ? vars[key] : match;
    });
  }

  /**
   * Dispatch due steps for a specific sequence
   */
  async dispatchDueSteps(tenantId, sequenceId = null) {
    const query = { tenantId, isActive: true };
    if (sequenceId) query._id = sequenceId;

    const sequences = await EmailSequence.find(query);
    const tenant = await Tenant.findById(tenantId).lean();
    const tenantName = tenant ? tenant.name : 'AttendEase';

    let totalDispatched = 0;
    const now = new Date();

    for (const seq of sequences) {
      if (!seq.steps || seq.steps.length === 0) continue;

      let seqModified = false;

      for (let i = 0; i < seq.enrollments.length; i++) {
        const enrollment = seq.enrollments[i];

        if (!['pending', 'in_progress'].includes(enrollment.status)) continue;
        if (enrollment.nextExecutionAt && enrollment.nextExecutionAt > now) continue;

        const nextStepIndex = enrollment.currentStep; // 0-based index for next step
        if (nextStepIndex >= seq.steps.length) {
          enrollment.status = 'completed';
          seq.stats.totalCompleted += 1;
          seqModified = true;
          continue;
        }

        const step = seq.steps[nextStepIndex];
        const stepNumber = step.stepNumber;

        // Context interpolation
        const vars = {
          name: enrollment.recipientName || 'Student',
          tenantName: tenantName,
          email: enrollment.recipientEmail,
          stepNumber: stepNumber,
          callToActionUrl: step.callToActionUrl || '',
          ...Object.fromEntries(enrollment.metadata || new Map()),
        };

        const interpolatedSubject = this.interpolateTemplate(step.subject, vars);
        const interpolatedBody = this.interpolateTemplate(step.templateBody, vars);

        const emailHtml = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
            <div style="margin-bottom: 20px;">
              <h2 style="margin: 0; color: #1e293b; font-size: 20px; font-weight: 700;">${interpolatedSubject}</h2>
            </div>
            <div style="color: #334155; font-size: 15px; line-height: 1.6; white-space: pre-line; margin-bottom: 24px;">
              ${interpolatedBody}
            </div>
            ${step.callToActionUrl ? `
              <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid #f1f5f9;">
                <a href="${step.callToActionUrl}" style="display: inline-block; padding: 12px 24px; background: #4f46e5; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">
                  ${step.callToActionText || 'Take Action'}
                </a>
              </div>
            ` : ''}
            <div style="margin-top: 32px; font-size: 12px; color: #94a3b8; text-align: center;">
              Sent by ${tenantName} Communications System.
            </div>
          </div>
        `;

        try {
          await sendMail({
            to: enrollment.recipientEmail,
            subject: interpolatedSubject,
            html: emailHtml,
            tenantId,
            tenantName,
            metadata: {
              sequenceId: seq._id.toString(),
              stepNumber: stepNumber,
              enrollmentId: enrollment._id ? enrollment._id.toString() : null,
            },
          });

          enrollment.stepHistory.push({
            stepNumber,
            dispatchedAt: new Date(),
            channel: step.channel,
            status: 'sent',
          });

          enrollment.currentStep += 1;
          enrollment.lastExecutedAt = new Date();
          enrollment.status = enrollment.currentStep >= seq.steps.length ? 'completed' : 'in_progress';

          // Schedule next step if any
          if (enrollment.currentStep < seq.steps.length) {
            const nextStep = seq.steps[enrollment.currentStep];
            const delayMs = (nextStep.delayDays || 0) * 86400000 + (nextStep.delayHours || 0) * 3600000;
            enrollment.nextExecutionAt = new Date(Date.now() + delayMs);
          } else {
            enrollment.nextExecutionAt = null;
            seq.stats.totalCompleted += 1;
          }

          seq.stats.totalSent += 1;
          seq.stats.totalDelivered += 1;
          totalDispatched += 1;
          seqModified = true;
        } catch (err) {
          logger.error(`Failed to dispatch step ${stepNumber} for ${enrollment.recipientEmail}: ${err.message}`);
          enrollment.stepHistory.push({
            stepNumber,
            dispatchedAt: new Date(),
            channel: step.channel,
            status: 'failed',
            error: err.message,
          });
          seqModified = true;
        }
      }

      if (seqModified) {
        await seq.save();
      }
    }

    return { totalDispatched };
  }

  /**
   * Evaluate dynamic triggers (e.g. low attendance cohorts or impending fees)
   */
  async evaluateTriggers(tenantId, triggerType = null) {
    const query = { tenantId, isActive: true };
    if (triggerType) query.triggerType = triggerType;

    const sequences = await EmailSequence.find(query);
    let newlyEnrolledCount = 0;

    for (const seq of sequences) {
      if (seq.triggerType === 'attendance_low') {
        const threshold = seq.triggerConditions?.minAttendancePercentage || 75;

        // Find students with low attendance
        const lowAttendanceRecords = await Attendance.aggregate([
          { $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } },
          {
            $group: {
              _id: '$student',
              total: { $sum: 1 },
              present: {
                $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] },
              },
            },
          },
          {
            $project: {
              student: '$_id',
              percentage: {
                $cond: [
                  { $eq: ['$total', 0] },
                  100,
                  { $multiply: [{ $divide: ['$present', '$total'] }, 100] },
                ],
              },
            },
          },
          { $match: { percentage: { $lt: threshold } } },
        ]);

        for (const record of lowAttendanceRecords) {
          const user = await User.findById(record.student).select('name email').lean();
          if (user && user.email) {
            const res = await this.enrollRecipient(tenantId, seq._id, {
              email: user.email,
              name: user.name,
              userId: user._id,
              metadata: {
                attendancePercentage: `${Math.round(record.percentage)}%`,
                threshold: `${threshold}%`,
              },
            });
            if (res.enrolled) newlyEnrolledCount += 1;
          }
        }
      } else if (seq.triggerType === 'fee_due') {
        const days = seq.triggerConditions?.daysBeforeDue || 3;
        const targetDate = new Date();
        targetDate.setDate(targetDate.getDate() + days);

        const impendingFees = await Fee.find({
          tenantId,
          status: { $in: ['pending', 'overdue'] },
          dueDate: { $lte: targetDate, $gte: new Date() },
        }).populate('student', 'name email').lean();

        for (const fee of impendingFees) {
          if (fee.student && fee.student.email) {
            const res = await this.enrollRecipient(tenantId, seq._id, {
              email: fee.student.email,
              name: fee.student.name,
              userId: fee.student._id,
              metadata: {
                amount: fee.amount,
                dueDate: fee.dueDate ? new Date(fee.dueDate).toLocaleDateString() : 'Soon',
                feeTitle: fee.title || 'Tuition Fee',
              },
            });
            if (res.enrolled) newlyEnrolledCount += 1;
          }
        }
      }
    }

    // Now dispatch any steps that are immediately due
    const dispatchResult = await this.dispatchDueSteps(tenantId);

    return {
      newlyEnrolledCount,
      totalDispatched: dispatchResult.totalDispatched,
    };
  }
}

module.exports = new EmailSequenceService();
