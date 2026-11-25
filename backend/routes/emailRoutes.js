const express = require('express');
const router = express.Router();
const EmailLog = require('../models/EmailLog');
const User = require('../models/User');
const logger = require('../utils/logger');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

/**
 * ============================================================================
 * BREVO WEBHOOK ENDPOINT
 * POST /api/email/webhook
 * Public endpoint consumed by Brevo transactional webhooks
 * ============================================================================
 */
router.post('/webhook', async (req, res) => {
  try {
    const rawEvents = Array.isArray(req.body) ? req.body : [req.body];
    let processed = 0;

    for (const ev of rawEvents) {
      if (!ev || typeof ev !== 'object') continue;

      const eventType = (ev.event || ev.type || '').toLowerCase();
      const messageId = ev['message-id'] || ev.messageId || ev['message_id'];
      const email = (ev.email || ev.recipient || '').toLowerCase().trim();
      const eventTimestamp = ev.date ? new Date(ev.date) : new Date();

      logger.info(`[EMAIL WEBHOOK] Received ${eventType} event for ${email}`, {
        messageId,
        eventType,
      });

      // Find matching EmailLog by messageId or by recent recipient email
      let logEntry = null;
      if (messageId) {
        logEntry = await EmailLog.findOne({ messageId });
      }
      if (!logEntry && email) {
        logEntry = await EmailLog.findOne({ to: email }).sort({ sentAt: -1 });
      }

      if (logEntry) {
        switch (eventType) {
          case 'delivered':
            logEntry.status = 'delivered';
            logEntry.deliveredAt = eventTimestamp;
            break;
          case 'opened':
          case 'unique_opened':
            logEntry.status = 'opened';
            if (!logEntry.openedAt) logEntry.openedAt = eventTimestamp;
            break;
          case 'click':
          case 'clicks':
            logEntry.status = 'clicked';
            if (!logEntry.clickedAt) logEntry.clickedAt = eventTimestamp;
            break;
          case 'hard_bounce':
          case 'soft_bounce':
          case 'blocked':
          case 'error':
            logEntry.status = 'bounced';
            logEntry.bouncedAt = eventTimestamp;
            logEntry.error = ev.reason || ev.description || 'Email delivery bounced';
            break;
          case 'spam':
            logEntry.status = 'complaint';
            logEntry.error = 'Marked as spam';
            break;
          case 'unsubscribed':
            logEntry.status = 'unsubscribed';
            logEntry.unsubscribedAt = eventTimestamp;
            break;
          default:
            break;
        }

        await logEntry.save();
        processed++;
      }

      // If user unsubscribed or complained, update user email preferences
      if (['unsubscribed', 'spam'].includes(eventType) && email) {
        await User.updateMany(
          { email },
          {
            $set: {
              'emailPreferences.unsubscribed': true,
              'emailPreferences.unsubscribedAt': eventTimestamp,
              'emailPreferences.marketing': false,
            },
          }
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Email webhook processed successfully',
      processed,
    });
  } catch (error) {
    logger.error('Error processing Brevo email webhook', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to process email webhook',
      error: error.message,
    });
  }
});

/**
 * ============================================================================
 * EMAIL PREFERENCE CENTER / UNSUBSCRIBE
 * GET /api/email/unsubscribe
 * POST /api/email/unsubscribe
 * ============================================================================
 */
router.get('/unsubscribe', async (req, res) => {
  const email = (req.query.email || '').toLowerCase().trim();

  if (req.headers.accept?.includes('application/json') || req.query.format === 'json') {
    const user = email ? await User.findOne({ email }).select('email emailPreferences').lean() : null;
    return res.json({
      email,
      unsubscribed: user?.emailPreferences?.unsubscribed || false,
    });
  }

  // Render a clean, standalone HTML preference page
  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Email Preferences - AttendEase</title>
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          background: #f8fafc;
          color: #334155;
          margin: 0;
          padding: 40px 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 100vh;
          box-sizing: border-box;
        }
        .card {
          background: #ffffff;
          max-width: 520px;
          width: 100%;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05);
          padding: 32px;
        }
        h2 {
          color: #1e293b;
          margin-top: 0;
          font-size: 22px;
        }
        p {
          font-size: 14px;
          line-height: 1.6;
          color: #64748b;
        }
        .form-group {
          margin: 20px 0;
        }
        label {
          display: block;
          margin-bottom: 8px;
          font-weight: 500;
          font-size: 14px;
        }
        input[type="email"] {
          width: 100%;
          padding: 10px 14px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          font-size: 14px;
          box-sizing: border-box;
        }
        .checkbox-group {
          margin: 16px 0;
        }
        .checkbox-item {
          display: flex;
          align-items: center;
          margin: 10px 0;
          font-size: 14px;
          color: #334155;
        }
        .checkbox-item input {
          margin-right: 10px;
        }
        button {
          background: #4f46e5;
          color: #ffffff;
          border: none;
          padding: 12px 24px;
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
          width: 100%;
          transition: background 0.20s;
        }
        button:hover {
          background: #4338ca;
        }
        .badge {
          background: #eef2ff;
          color: #4f46e5;
          padding: 4px 10px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 600;
          display: inline-block;
          margin-bottom: 12px;
        }
        .success-box {
          display: none;
          background: #f0fdf4;
          border: 1px solid #86efac;
          color: #166534;
          padding: 16px;
          border-radius: 6px;
          font-size: 14px;
          text-align: center;
          margin-top: 16px;
        }
      </style>
    </head>
    <body>
      <div class="card">
        <span class="badge">AttendEase Notifications</span>
        <h2>Manage Email Preferences</h2>
        <p>Choose the types of email communications you would like to receive. Critical security alerts, password resets, and verification codes will always be delivered.</p>

        <form id="unsubForm">
          <div class="form-group">
            <label for="email">Your Email Address</label>
            <input type="email" id="email" name="email" value="${email}" required readonly>
          </div>

          <div class="checkbox-group">
            <div class="checkbox-item">
              <input type="checkbox" id="absenceAlerts" name="absenceAlerts" checked>
              <label for="absenceAlerts" style="margin: 0; font-weight: normal;">Absence and academic early warnings</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="systemUpdates" name="systemUpdates" checked>
              <label for="systemUpdates" style="margin: 0; font-weight: normal;">Institutional announcements and newsletters</label>
            </div>
            <div class="checkbox-item">
              <input type="checkbox" id="unsubscribeAll" name="unsubscribeAll">
              <label for="unsubscribeAll" style="margin: 0; font-weight: 600; color: #dc2626;">Unsubscribe from all non-essential emails</label>
            </div>
          </div>

          <button type="submit" id="submitBtn">Save Preferences</button>
        </form>

        <div id="successBox" class="success-box">
          Your preferences have been saved successfully.
        </div>
      </div>

      <script>
        document.getElementById('unsubForm').addEventListener('submit', async function(e) {
          e.preventDefault();
          const email = document.getElementById('email').value;
          const unsubscribeAll = document.getElementById('unsubscribeAll').checked;
          const absenceAlerts = !unsubscribeAll && document.getElementById('absenceAlerts').checked;
          const systemUpdates = !unsubscribeAll && document.getElementById('systemUpdates').checked;

          const btn = document.getElementById('submitBtn');
          btn.disabled = true;
          btn.innerText = 'Saving...';

          try {
            const res = await fetch('/api/email/unsubscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                email,
                unsubscribeAll,
                preferences: {
                  absenceAlerts,
                  systemUpdates,
                  marketing: false,
                },
              }),
            });
            const data = await res.json();
            if (data.success) {
              document.getElementById('unsubForm').style.display = 'none';
              document.getElementById('successBox').style.display = 'block';
            } else {
              alert(data.message || 'Error updating preferences');
              btn.disabled = false;
              btn.innerText = 'Save Preferences';
            }
          } catch (err) {
            alert('Failed to connect to server');
            btn.disabled = false;
            btn.innerText = 'Save Preferences';
          }
        });
      </script>
    </body>
    </html>
  `;

  res.send(html);
});

router.post('/unsubscribe', async (req, res) => {
  try {
    const { email, unsubscribeAll = true, preferences = {} } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email address is required' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    await User.updateMany(
      { email: normalizedEmail },
      {
        $set: {
          'emailPreferences.unsubscribed': !!unsubscribeAll,
          'emailPreferences.unsubscribedAt': new Date(),
          'emailPreferences.absenceAlerts': preferences.absenceAlerts !== false,
          'emailPreferences.systemUpdates': preferences.systemUpdates !== false,
          'emailPreferences.marketing': false,
        },
      }
    );

    await EmailLog.updateMany(
      { to: normalizedEmail },
      {
        $set: {
          status: 'unsubscribed',
          unsubscribedAt: new Date(),
        },
      }
    );

    logger.info(`Updated email preferences for ${normalizedEmail}`, { unsubscribeAll, preferences });

    return res.json({
      success: true,
      message: 'Preferences updated successfully',
    });
  } catch (error) {
    logger.error('Error updating unsubscribe preferences', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to update preferences',
      error: error.message,
    });
  }
});

/**
 * ============================================================================
 * ADMIN EMAIL LOGS & STATS
 * GET /api/email/logs
 * GET /api/email/stats
 * ============================================================================
 */
router.get('/logs', authenticateToken, authorizeRoles(['admin', 'super_admin']), async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const skip = (page - 1) * limit;

    const filter = {};
    const resolvedTenantId = req.tenantId || req.user?.tenantId;
    if (req.user.role === 'admin' && resolvedTenantId) {
      filter.tenantId = resolvedTenantId;
    } else if (req.query.tenantId) {
      filter.tenantId = req.query.tenantId;
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.template) {
      filter.template = req.query.template;
    }
    if (req.query.to) {
      filter.to = { $regex: req.query.to, $options: 'i' };
    }
    if (req.query.startDate || req.query.endDate) {
      filter.sentAt = {};
      if (req.query.startDate) filter.sentAt.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.sentAt.$lte = new Date(req.query.endDate);
    }

    const [logs, total] = await Promise.all([
      EmailLog.find(filter)
        .sort({ sentAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      EmailLog.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    logger.error('Error fetching email logs', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch email logs',
      error: error.message,
    });
  }
});

router.get('/stats', authenticateToken, authorizeRoles(['admin', 'super_admin']), async (req, res) => {
  try {
    const filter = {};
    const resolvedTenantId = req.tenantId || req.user?.tenantId;
    if (req.user.role === 'admin' && resolvedTenantId) {
      filter.tenantId = resolvedTenantId;
    } else if (req.query.tenantId) {
      filter.tenantId = req.query.tenantId;
    }

    const stats = await EmailLog.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]);

    const formattedStats = {
      total: 0,
      sent: 0,
      delivered: 0,
      opened: 0,
      clicked: 0,
      bounced: 0,
      failed: 0,
      unsubscribed: 0,
    };

    stats.forEach(item => {
      formattedStats.total += item.count;
      if (formattedStats[item._id] !== undefined) {
        formattedStats[item._id] = item.count;
      }
    });

    return res.json({
      success: true,
      data: formattedStats,
    });
  } catch (error) {
    logger.error('Error fetching email stats', { error: error.message });
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch email stats',
      error: error.message,
    });
  }
});

module.exports = router;
