/**
 * AttendEase In-App Feedback & CSAT/NPS Survey Routes (L5)
 */

const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const SurveyResponse = require('../models/SurveyResponse');
const SurveyCampaign = require('../models/SurveyCampaign');
const mongoose = require('mongoose');

/**
 * POST /api/surveys/create
 * Create and broadcast a new active CSAT survey for campus stakeholders
 */
router.post('/create', authenticateToken, authorizeRoles(['admin', 'super_admin']), async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.tenant?._id;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const { title, subtitle, category, targetRoles, expiresAt } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Survey title is required' });
    }

    // Deactivate existing active surveys for this campus
    await SurveyCampaign.updateMany(
      { tenantId: new mongoose.Types.ObjectId(tenantId), isActive: true },
      { $set: { isActive: false } }
    );

    const campaign = await SurveyCampaign.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      title: title.trim(),
      subtitle: subtitle ? subtitle.trim() : 'Your feedback helps us continuously improve the campus experience.',
      category: category || 'campus_experience',
      targetRoles: Array.isArray(targetRoles) && targetRoles.length > 0 ? targetRoles : ['student', 'teacher', 'parent'],
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      isActive: true,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: 'CSAT survey created and broadcast across campus!',
      data: campaign,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/surveys/active
 * Retrieve the currently active survey for the requesting user's tenant & role
 */
router.get('/active', authenticateToken, async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.tenant?._id;
    if (!tenantId) {
      return res.status(200).json({ success: true, data: null });
    }

    const now = new Date();
    const query = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    };

    const campaign = await SurveyCampaign.findOne(query).sort({ createdAt: -1 }).lean();
    if (!campaign) {
      return res.status(200).json({ success: true, data: null });
    }

    // Role filtering: only show if user's role is in targetRoles (or targetRoles includes 'all')
    const userRole = req.user.role || 'student';
    const targetRoles = Array.isArray(campaign.targetRoles) ? campaign.targetRoles : [];
    if (targetRoles.length > 0 && !targetRoles.includes(userRole) && !targetRoles.includes('all')) {
      return res.status(200).json({ success: true, data: null });
    }

    // Check if user has already submitted this specific survey
    const alreadySubmitted = await SurveyResponse.exists({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      userId: req.user._id,
      surveyId: campaign._id,
    });

    return res.status(200).json({
      success: true,
      data: {
        ...campaign,
        alreadySubmitted: Boolean(alreadySubmitted),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * PATCH /api/surveys/close/:id
 * Closes an active survey campaign
 */
router.patch('/close/:id', authenticateToken, authorizeRoles(['admin', 'super_admin']), async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.tenant?._id;
    const { id } = req.params;

    const campaign = await SurveyCampaign.findOneAndUpdate(
      { _id: id, tenantId: new mongoose.Types.ObjectId(tenantId) },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!campaign) {
      return res.status(404).json({ success: false, message: 'Survey campaign not found' });
    }

    return res.status(200).json({
      success: true,
      message: 'Survey closed successfully',
      data: campaign,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/surveys/submit
 * Submit in-app CSAT / NPS feedback
 */
router.post('/submit', authenticateToken, async (req, res) => {
  try {
    const { surveyId, category, rating, npsScore, feedback, metadata } = req.body;
    const tenantId = req.user.tenantId || req.tenant?._id;
    if (!tenantId) {
      return res.status(400).json({ success: false, message: 'Tenant context required for survey submission' });
    }

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }

    if (surveyId && mongoose.Types.ObjectId.isValid(surveyId)) {
      const existing = await SurveyResponse.findOne({
        tenantId: new mongoose.Types.ObjectId(tenantId),
        userId: req.user._id || req.user.id,
        surveyId: new mongoose.Types.ObjectId(surveyId),
      });
      if (existing) {
        return res.status(400).json({ success: false, message: 'You have already submitted this survey' });
      }
    }

    const doc = await SurveyResponse.create({
      tenantId,
      userId: req.user._id || req.user.id,
      surveyId: surveyId && mongoose.Types.ObjectId.isValid(surveyId) ? new mongoose.Types.ObjectId(surveyId) : undefined,
      category: category || 'campus_experience',
      rating,
      npsScore: npsScore !== undefined ? npsScore : rating * 2, // Auto-normalize to 10 if omitted
      feedback: feedback ? feedback.trim() : '',
      metadata: metadata || {}
    });

    return res.status(201).json({
      success: true,
      message: 'Thank you for your valuable feedback!',
      data: doc
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/surveys/stats
 * Aggregate CSAT and NPS metrics for administrators
 */
router.get('/stats', authenticateToken, authorizeRoles(['admin', 'super_admin']), async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.tenant?._id || req.query.tenantId;
    const query = {};
    if (tenantId && mongoose.Types.ObjectId.isValid(tenantId)) {
      query.tenantId = new mongoose.Types.ObjectId(tenantId);
    } else if (req.user.role !== 'super_admin') {
      return res.status(400).json({ success: false, message: 'Tenant context required' });
    }

    const responses = await SurveyResponse.find(query).lean();
    if (responses.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          totalResponses: 0,
          averageCsat: 0,
          npsScore: 0,
          promoters: 0,
          passives: 0,
          detractors: 0
        }
      });
    }

    const total = responses.length;
    const avgCsat = responses.reduce((acc, cur) => acc + cur.rating, 0) / total;

    // NPS Calculation: % Promoters (9-10) - % Detractors (0-6)
    let promoters = 0;
    let passives = 0;
    let detractors = 0;

    responses.forEach((r) => {
      const score = r.npsScore !== undefined ? r.npsScore : r.rating * 2;
      if (score >= 9) promoters++;
      else if (score >= 7) passives++;
      else detractors++;
    });

    const nps = Math.round(((promoters - detractors) / total) * 100);

    return res.status(200).json({
      success: true,
      data: {
        totalResponses: total,
        averageCsat: parseFloat(avgCsat.toFixed(2)),
        npsScore: nps,
        promoters,
        passives,
        detractors
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
