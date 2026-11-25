/**
 * Test: Abrupt Process Termination & In-Memory Buffer Loss Demonstration
 *
 * Demonstrates the trade-off of the 500ms in-memory batching buffer:
 * Spawns a child process that queues 25 activity logs into memory and gets
 * hard-killed (SIGKILL / unhandled exit) before the 500ms flush timer ticks.
 * Verifies how many entries were safely in Atlas vs lost in the process crash.
 */

const { spawn } = require('child_process');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function runKillBufferTest() {
  const testRunId = `kill-test-${Date.now()}`;
  console.log('================================================================================');
  console.log('     ACTIVITY LOGGER: HARD-KILL BUFFER LOSS DEMONSTRATION TEST                  ');
  console.log('================================================================================');
  console.log(`Test Run ID: ${testRunId}`);
  console.log('Starting child process to enqueue 25 audit log entries and immediately crash...\n');

  // Inline child script code executed by node -e
  const childScript = `
    const mongoose = require('mongoose');
    const path = require('path');
    require('dotenv').config({ path: path.join(__dirname, '../.env') });
    const { logActivity } = require('./utils/activityLogger');

    (async () => {
      await mongoose.connect(process.env.MONGO_URI);
      const testId = '${testRunId}';
      
      // Enqueue 25 log entries into the in-memory buffer
      for (let i = 1; i <= 25; i++) {
        logActivity({
          description: \`\${testId}-entry-\${i}\`,
          endpoint: '/api/test/kill',
          statusCode: 200,
        });
      }
      console.log('CHILD: 25 activity log entries enqueued into memory buffer.');
      console.log('CHILD: Hard crashing process immediately (SIGKILL) before 500ms flush timer...');
      
      // Abrupt termination without graceful shutdown handlers
      process.kill(process.pid, 'SIGKILL');
    })();
  `;

  const child = spawn(process.execPath, ['-e', childScript], {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
  });

  await new Promise((resolve) => {
    child.on('close', (code, signal) => {
      console.log(`\nCHILD PROCESS EXITED with signal: ${signal || 'none'}, exit code: ${code}`);
      resolve();
    });
  });

  // Verify in MongoDB Atlas
  console.log('\nConnecting to MongoDB Atlas to inspect persisted records...');
  await mongoose.connect(process.env.MONGO_URI);
  const APILog = require('../models/APILog');

  const persistedDocs = await APILog.find({ description: new RegExp(testRunId) }).lean();
  const enqueuedCount = 25;
  const persistedCount = persistedDocs.length;
  const lostCount = enqueuedCount - persistedCount;

  console.log('\n================================================================================');
  console.log('                           BUFFER LOSS TEST RESULTS                             ');
  console.log('================================================================================');
  console.table([
    {
      'Total Enqueued': enqueuedCount,
      'Persisted in Atlas': persistedCount,
      'Lost in Crash': lostCount,
      'Loss Rate': `${((lostCount / enqueuedCount) * 100).toFixed(1)}%`,
      'Conclusion': lostCount === 25 ? 'Expected: Hard crash lost all 25 un-flushed items' : 'Partial flush occurred'
    }
  ]);

  if (persistedCount > 0) {
    await APILog.deleteMany({ description: new RegExp(testRunId) });
  }

  await mongoose.disconnect();
  console.log('Cleanup complete.\n');
}

runKillBufferTest().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
