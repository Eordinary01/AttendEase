/**
 * SLA Credit Ledger & Incident Escalation Automation Test Suite
 *
 * Verifies:
 * 1. Automatic credit calculation on incident resolution (50% for >43.2m downtime)
 * 2. Minor downtime threshold evaluation (10% for >4.32m downtime)
 * 3. Scheduled maintenance exclusion (0% credit for maintenance incidents)
 * 4. Automatic monthly credit application batching and status transition to 'applied'
 * 5. Critical incident escalation (admin notification & support ticket creation)
 * 6. Credit calculator leak fix (stripped for tenant admin, preserved for super-admin)
 * 7. Dummy data removal verification (real campus architect / designation prompt)
 *
 * Usage:
 *   node backend/tests/slaAutomation.test.js
 */

process.env.NODE_ENV = 'test';
process.env.DEMO_MODE = 'true';

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const assert = require('assert');
const mongoose = require('mongoose');

const slaService = require('../services/slaService');
const { applyMonthlyCredits } = require('../services/slaCreditApplier');
const SLAIncident = require('../models/SLAIncident');
const SLACreditLedger = require('../models/SLACreditLedger');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const SupportTicket = require('../models/SupportTicket');

async function runAutomationTests() {
  if (mongoose.connection.readyState === 0) {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI environment variable is required to run tests');
    }
    await mongoose.connect(process.env.MONGO_URI);
  }

  console.log('\n========================================');
  console.log('   SLA AUTOMATION SANDBOX TEST SUITE    ');
  console.log('========================================\n');

  let passedTests = 0;
  let totalTests = 0;

  async function test(name, fn) {
    totalTests++;
    try {
      await fn();
      console.log(`✅ [PASS] ${name}`);
      passedTests++;
    } catch (err) {
      console.error(`❌ [FAIL] ${name}: ${err.message}`);
      if (err.stack) console.error(err.stack);
    }
  }

  // Bind to existing AttendEase Demo Academy tenant
  const demoTenant = await Tenant.findOne({
    $or: [{ subdomain: 'demo' }, { name: 'AttendEase Demo Academy' }, { isDemo: true }],
  });
  if (!demoTenant) {
    throw new Error('AttendEase Demo Academy tenant not found. Please ensure demo tenant is seeded.');
  }

  const demoUser = await User.findOne({ tenantId: demoTenant._id, role: 'admin' });
  if (!demoUser) {
    throw new Error('Admin user for AttendEase Demo Academy not found.');
  }

  const demoTenantId = demoTenant._id;
  const demoUserId = demoUser._id;

  // Cleanup helper for test artifacts
  const createdIncidentIds = [];
  const createdTicketIds = [];

  try {
    // TEST 1: Critical downtime (50 mins) triggers 50% credit
    await test('Critical downtime (50 mins) triggers 50% credit', async () => {
      const startedAt = new Date(Date.now() - 50 * 60 * 1000);
      const incident = await SLAIncident.create({
        tenantId: demoTenantId,
        title: 'Test Critical Outage - Core API Crash',
        description: 'Automated test incident verifying 50% credit tier',
        status: 'investigating',
        impact: 'critical',
        startedAt,
        isMaintenance: false,
        createdBy: demoUserId,
      });
      createdIncidentIds.push(incident._id);

      const resolved = await slaService.resolveIncident(
        incident._id,
        { message: 'Issue resolved by engineer' },
        demoUserId
      );

      assert.strictEqual(resolved.status, 'resolved');
      assert.ok(resolved.downtimeMinutes >= 49, `Expected >= 49m downtime, got ${resolved.downtimeMinutes}`);

      const credits = await SLACreditLedger.find({ incidentId: incident._id });
      assert.strictEqual(credits.length, 1, 'Expected exactly 1 credit entry');
      assert.strictEqual(credits[0].creditPercent, 50, 'Expected 50% credit percent');
      assert.strictEqual(credits[0].status, 'approved', 'Expected status approved');
      assert.ok(credits[0].creditAmount > 0, 'Expected positive creditAmount');
      assert.strictEqual(resolved.creditsCalculated, credits[0].creditAmount);
    });

    // TEST 2: Minor downtime (5 mins) triggers 10% credit
    await test('Minor downtime (5 mins) triggers 10% credit', async () => {
      const startedAt = new Date(Date.now() - 5 * 60 * 1000);
      const incident = await SLAIncident.create({
        tenantId: demoTenantId,
        title: 'Test Minor Outage - Brief Degradation',
        description: 'Automated test incident verifying 10% credit tier',
        status: 'investigating',
        impact: 'minor',
        startedAt,
        isMaintenance: false,
        createdBy: demoUserId,
      });
      createdIncidentIds.push(incident._id);

      const resolved = await slaService.resolveIncident(
        incident._id,
        { message: 'Resolved minor degradation' },
        demoUserId
      );

      const credits = await SLACreditLedger.find({ incidentId: incident._id });
      assert.strictEqual(credits.length, 1);
      assert.strictEqual(credits[0].creditPercent, 10, 'Expected 10% credit percent');
      assert.strictEqual(credits[0].status, 'approved');
    });

    // TEST 3: Maintenance incident triggers 0% credit
    await test('Maintenance incident triggers 0% credit', async () => {
      const startedAt = new Date(Date.now() - 60 * 60 * 1000);
      const incident = await SLAIncident.create({
        tenantId: demoTenantId,
        title: 'Test Scheduled Maintenance Window',
        description: 'Scheduled database indexing and cache warmup',
        status: 'investigating',
        impact: 'none',
        startedAt,
        isMaintenance: true, // Maintenance is contractually excluded
        createdBy: demoUserId,
      });
      createdIncidentIds.push(incident._id);

      await slaService.resolveIncident(
        incident._id,
        { message: 'Maintenance window completed successfully' },
        demoUserId
      );

      const credits = await SLACreditLedger.find({ incidentId: incident._id });
      assert.strictEqual(credits.length, 0, 'Maintenance should not generate SLA breach credits');
    });

    // TEST 4: Monthly credit application applies credits automatically
    await test('Monthly credit application applies credits automatically', async () => {
      const testCycle = `TestCycle-${Date.now()}`;
      const claimRef = `TEST-AUTO-APPLY-${Date.now()}`;

      const credit = await SLACreditLedger.create({
        tenantId: demoTenantId,
        claimReference: claimRef,
        type: 'breach_credit',
        status: 'approved',
        creditAmount: 750,
        creditPercent: 25,
        billingCycle: testCycle,
        reason: 'Monthly credit application test fixture',
        claimedBy: demoUserId,
        approvedBy: demoUserId,
        reviewedAt: new Date(),
      });

      const result = await applyMonthlyCredits({ billingCycle: testCycle });
      assert.ok(result.applied >= 1, `Expected at least 1 applied credit, got ${result.applied}`);
      assert.ok(result.totalCredit >= 750, `Expected total credit >= 750, got ${result.totalCredit}`);

      const updated = await SLACreditLedger.findById(credit._id);
      assert.strictEqual(updated.status, 'applied');
      assert.ok(updated.appliedAt instanceof Date);

      // Clean up test entry
      await SLACreditLedger.deleteOne({ _id: credit._id });
    });

    // TEST 5: Critical incident triggers escalation notifications
    await test('Critical incident triggers escalation notifications', async () => {
      const incident = await slaService.logIncident(
        {
          tenantId: demoTenantId,
          title: 'Test Major Escalation Incident',
          description: 'Automated test verifying support ticket creation and notification dispatch',
          impact: 'critical',
          affectedComponents: ['api', 'database', 'redis'],
          startedAt: new Date(),
          isMaintenance: false,
        },
        demoUserId
      );
      createdIncidentIds.push(incident._id);

      assert.strictEqual(incident.status, 'investigating');
      assert.strictEqual(incident.impact, 'critical');

      // Verify that a support ticket was automatically opened for platform tracking
      const ticket = await SupportTicket.findOne({
        tenantId: demoTenantId,
        subject: { $regex: /Test Major Escalation Incident/ },
      });
      assert.ok(ticket, 'Support ticket should be automatically generated for critical incident');
      assert.strictEqual(ticket.priority, 'urgent');
      assert.strictEqual(ticket.category, 'technical');
      createdTicketIds.push(ticket._id);
    });

    // TEST 6: Credit calculator leak fix verified
    await test('Credit calculator leak fix verified', async () => {
      // Non-super-admin context (Tenant Admin)
      const tenantSummary = await slaService.getTenantSLASummary(demoTenantId, false);
      assert.strictEqual(
        tenantSummary.creditSchedule,
        undefined,
        'creditSchedule should be hidden from tenant admin'
      );
      assert.strictEqual(
        tenantSummary.credits.creditPercent,
        undefined,
        'credits.creditPercent should be hidden from tenant admin'
      );
      assert.strictEqual(
        tenantSummary.credits.creditAmount,
        undefined,
        'credits.creditAmount should be hidden from tenant admin'
      );

      // Super-admin context
      const superAdminSummary = await slaService.getTenantSLASummary(demoTenantId, true);
      assert.ok(
        Array.isArray(superAdminSummary.creditSchedule),
        'creditSchedule should be visible to super_admin'
      );
      assert.ok(
        typeof superAdminSummary.credits.creditPercent === 'number',
        'credits.creditPercent should be visible to super_admin'
      );
      assert.ok(
        typeof superAdminSummary.credits.creditAmount === 'number',
        'credits.creditAmount should be visible to super_admin'
      );
    });

    // TEST 7: Dummy data removal verified
    await test('Dummy data removal verified', async () => {
      const summary = await slaService.getTenantSLASummary(demoTenantId, false);
      const jsonStr = JSON.stringify(summary);

      // Ensure dummy name "Rajesh K. Verma" does not exist anywhere in response
      assert.strictEqual(
        jsonStr.includes('Rajesh K. Verma'),
        false,
        'Dummy engineer "Rajesh K. Verma" must not be present'
      );

      // Verify dedicatedSupport object format
      assert.ok(summary.dedicatedSupport, 'dedicatedSupport object must exist');
      assert.strictEqual(typeof summary.dedicatedSupport.assigned, 'boolean');
      if (!summary.dedicatedSupport.assigned) {
        assert.ok(
          summary.dedicatedSupport.message && summary.dedicatedSupport.message.length > 0,
          'Unassigned state must provide clear self-service designation message'
        );
      }
    });
  } finally {
    // Teardown: Clean up test artifacts cleanly
    if (createdIncidentIds.length > 0) {
      await SLAIncident.deleteMany({ _id: { $in: createdIncidentIds } });
      await SLACreditLedger.deleteMany({ incidentId: { $in: createdIncidentIds } });
    }
    if (createdTicketIds.length > 0) {
      await SupportTicket.deleteMany({ _id: { $in: createdTicketIds } });
    }
  }

  console.log(`\n=== TEST RUN COMPLETE: ${passedTests} / ${totalTests} PASSED ===\n`);

  if (passedTests !== totalTests) {
    throw new Error(`${totalTests - passedTests} tests failed`);
  }
}

if (require.main === module) {
  runAutomationTests()
    .then(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Test suite failed:', err);
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
      process.exit(1);
    });
} else {
  module.exports = runAutomationTests;
}
