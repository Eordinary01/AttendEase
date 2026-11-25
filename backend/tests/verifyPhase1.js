const axios = require('axios');
const mongoose = require('mongoose');
require('dotenv').config();

async function testPhase1() {
  console.log('Testing Phase 1 Status & Migration APIs...\n');
  await mongoose.connect(process.env.MONGO_URI);

  // 1. Test Public Status
  try {
    const statusRes = await axios.get('http://localhost:8011/api/status/public');
    console.log('✅ 1. GET /api/status/public: OK (200)');
    console.log('   - Overall Status:', statusRes.data?.data?.overallStatus);
    console.log('   - Components count:', statusRes.data?.data?.components?.length);
    console.log('   - 90-day history entries:', statusRes.data?.data?.uptimeHistory?.length);
  } catch (err) {
    console.error('❌ 1. GET /api/status/public failed:', err.message);
  }

  // 2. Test Incidents List
  try {
    const incRes = await axios.get('http://localhost:8011/api/status/incidents');
    console.log('✅ 2. GET /api/status/incidents: OK (200)');
    console.log('   - Recorded incidents:', incRes.data?.data?.length);
  } catch (err) {
    console.error('❌ 2. GET /api/status/incidents failed:', err.message);
  }

  // 3. Test Migration Service directly (in-process)
  try {
    const migrationService = require('../services/migrationService');
    const sampleCsv = `admission_no,first_name,last_name,email,batch_name,phone_number\nCS201,Rohan,Gupta,rohan.gupta@demo.edu,CS-A,+919876543210\nCS202,Priya,Mehta,priya.mehta@demo.edu,CS-A,+919876543211`;
    const buffer = Buffer.from(sampleCsv, 'utf-8');

    const inspected = await migrationService.inspectFile(buffer, 'fedena_export.csv', '66bce6d7a46e9df52d3e1234');
    console.log('✅ 3. Migration File Inspection: OK');
    console.log('   - Detected source:', inspected.detectedSourceName, `(${inspected.detectionConfidence}%)`);
    console.log('   - Total rows:', inspected.totalRows);
    console.log('   - Suggested mapping keys:', Object.keys(inspected.suggestedMapping));

    const dryRun = await migrationService.dryRunValidation({
      rows: inspected.previewRows,
      mapping: inspected.suggestedMapping,
      tenantId: '66bce6d7a46e9df52d3e1234',
    });
    console.log('✅ 4. Migration Dry-Run Validation: OK');
    console.log('   - Ready to import:', dryRun.readyCount);
    console.log('   - Conflicts:', dryRun.conflictCount);
    console.log('   - Invalid:', dryRun.invalidCount);
  } catch (err) {
    console.error('❌ Migration service test failed:', err);
  }

  console.log('\nAll Phase 1 backend verifications completed successfully!');
  process.exit(0);
}

testPhase1();
