const logger = require('./logger');
const { sendMail } = require('./emailService');

/**
 * SLA Notification Dispatcher
 * Sends incident escalation and monthly credit alerts to tenant administrators.
 * Automatically suppresses external delivery in DEMO_MODE.
 */

/**
 * Send SLA incident escalation notification email
 */
async function sendIncidentNotification({
  to,
  tenantName = 'Campus',
  title,
  description,
  startedAt = new Date(),
  impact = 'critical',
  components = [],
  tenantId = null,
}) {
  const isDemo = process.env.DEMO_MODE === 'true';

  if (isDemo) {
    logger.info('[DEMO SANDBOX] Suppressing live email for SLA incident escalation', {
      to,
      title,
      impact,
      tenantName,
    });
    return { success: true, simulated: true };
  }

  const subject = `🚨 [AttendEase SLA Alert] ${impact.toUpperCase()} Incident: ${title}`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #e11d48; margin-top: 0;">SLA Incident Escalation Notice</h2>
      <p>Dear ${tenantName} Administrator,</p>
      <p>An incident affecting the AttendEase platform has been detected and escalated in accordance with your Enterprise Service Level Agreement.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr><td style="padding: 8px 0; color: #64748b; font-weight: 600;">Incident:</td><td style="padding: 8px 0; color: #0f172a;">${title}</td></tr>
        <tr><td style="padding: 8px 0; color: #64748b; font-weight: 600;">Severity:</td><td style="padding: 8px 0; color: #e11d48; text-transform: uppercase; font-weight: bold;">${impact}</td></tr>
        <tr><td style="padding: 8px 0; color: #64748b; font-weight: 600;">Started At:</td><td style="padding: 8px 0; color: #0f172a;">${new Date(startedAt).toLocaleString()}</td></tr>
        <tr><td style="padding: 8px 0; color: #64748b; font-weight: 600;">Affected Systems:</td><td style="padding: 8px 0; color: #0f172a;">${components.join(', ') || 'Core API'}</td></tr>
      </table>
      <div style="background-color: #f8fafc; padding: 12px; border-left: 4px solid #e11d48; margin: 16px 0;">
        <strong>Details:</strong><br/>
        ${description || 'Engineers are actively investigating and resolving this incident.'}
      </div>
      <p style="color: #64748b; font-size: 13px;">Our engineering team is actively monitoring resolution. If this downtime exceeds contractual thresholds, service credits will be automatically calculated and credited to your account upon resolution.</p>
    </div>
  `;

  try {
    return await sendMail({
      to,
      subject,
      html,
      tenantId,
      tenantName,
      template: 'sla-incident-escalation',
      priority: 'critical',
    });
  } catch (err) {
    logger.error('Failed to send SLA incident notification', { error: err.message, to, title });
    return { success: false, error: err.message };
  }
}

/**
 * Send SLA credit application notification email
 */
async function sendCreditNotification({
  to,
  tenantName = 'Campus',
  creditAmount = 0,
  billingCycle,
  tenantId = null,
}) {
  const isDemo = process.env.DEMO_MODE === 'true';

  if (isDemo) {
    logger.info('[DEMO SANDBOX] Suppressing live email for SLA credit application', {
      to,
      creditAmount,
      billingCycle,
      tenantName,
    });
    return { success: true, simulated: true };
  }

  const subject = `💳 [AttendEase SLA] ₹${creditAmount} Service Credit Applied (${billingCycle})`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #16a34a; margin-top: 0;">SLA Service Credit Applied</h2>
      <p>Dear ${tenantName} Administrator,</p>
      <p>In accordance with your Enterprise Service Level Agreement, an automatic service credit of <strong>₹${creditAmount}</strong> has been applied to your account for the <strong>${billingCycle}</strong> billing cycle.</p>
      <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 6px; padding: 16px; margin: 16px 0; text-align: center;">
        <span style="font-size: 13px; color: #166534; text-transform: uppercase; font-weight: 600;">Applied Credit Amount</span>
        <div style="font-size: 28px; font-weight: bold; color: #15803d; margin-top: 4px;">₹${creditAmount.toLocaleString('en-IN')}</div>
      </div>
      <p style="color: #475569; font-size: 14px;">This credit will be automatically deducted from your upcoming monthly subscription invoice.</p>
      <p style="color: #64748b; font-size: 12px; margin-top: 24px;">You can view detailed incident logs and your complete credit ledger at any time in the AttendEase SLA Dashboard.</p>
    </div>
  `;

  try {
    return await sendMail({
      to,
      subject,
      html,
      tenantId,
      tenantName,
      template: 'sla-credit-applied',
      priority: 'high',
    });
  } catch (err) {
    logger.error('Failed to send SLA credit notification', { error: err.message, to, creditAmount });
    return { success: false, error: err.message };
  }
}

/**
 * Send Slack escalation webhook notification
 */
async function sendSlackNotification(webhookUrl, message, details = '') {
  if (!webhookUrl) return;

  const isDemo = process.env.DEMO_MODE === 'true';
  if (isDemo) {
    logger.info('[DEMO SANDBOX] Suppressing live Slack webhook dispatch', { message, details });
    return;
  }

  try {
    const payload = JSON.stringify({
      text: message,
      attachments: [{
        color: '#e11d48',
        fields: [{ title: 'Details', value: details, short: false }],
        footer: 'AttendEase SLA Engine',
        ts: Math.floor(Date.now() / 1000),
      }],
    });

    if (typeof fetch === 'function') {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
    } else {
      const https = require('https');
      const url = new URL(webhookUrl);
      const req = https.request({
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      });
      req.on('error', (e) => logger.warn('Slack webhook request error', { error: e.message }));
      req.write(payload);
      req.end();
    }
  } catch (err) {
    logger.warn('Error sending Slack SLA notification', { error: err.message });
  }
}

module.exports = {
  sendIncidentNotification,
  sendCreditNotification,
  sendSlackNotification,
};
