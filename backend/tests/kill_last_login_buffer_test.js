/**
 * Test: Abrupt Process Termination & lastLoginAt Buffer Loss Demonstration
 *
 * Demonstrates the trade-off of the 1000ms in-memory Map buffer:
 * Spawns a child process that queues lastLoginAt updates for 25 users,
 * and gets hard-killed (SIGKILL) before the 1000ms flush timer ticks.
 * Verifies and reports how many updates were lost versus written.
 */

const { spawn } = require('child_process');
const path = require('path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function runKillLastLoginBufferTest() {
  console.log('================================================================================');
  console.log('     LASTLOGIN BUFFER: HARD-KILL LOSS DEMONSTRATION TEST                        ');
  console.log('================================================================================');

  await mongoose.connect(process.env.MONGO_URI);
  const User = require('../models/User');

  // Select 25 test student users
  const testUsers = await User.find({ email: /^student.*@apex\.edu$/ }).limit(25).lean();
  if (testUsers.length < 25) {
    console.error('Not enough test student users found.');
    await mongoose.disconnect();
    return;
  }

  // Record baseline timestamps
  const userIds = testUsers.map(u => String(u._id));
  const baselineTimestamps = new Map(testUsers.map(u => [String(u._id), u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0]));
  await mongoose.disconnect();

  const childScript = `
    const mongoose = require('mongoose');
    const path = require('path');
    require('dotenv').config({ path: path.join(__dirname, '../.env') });
    const { recordLastLogin, getLastLoginWriterStats } = require('./utils/lastLoginWriter');

    (async () => {
      await mongoose.connect(process.env.MONGO_URI);
      const ids = ${JSON.stringify(userIds)};
      const targetTime = new Date(Date.now() + 10000); // 10s into future to easily distinguish
      
      for (const id of ids) {
        recordLastLogin(id, targetTime);
      }
      
      const stats = getLastLoginWriterStats();
      console.log('CHILD: Enqueued ' + stats.bufferSize + ' distinct user logins into lastLoginAt buffer.');
      console.log('CHILD: Hard crashing process immediately (SIGKILL) before 1000ms flush timer...');
      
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

  // Reconnect and verify what made it to Atlas
  await mongoose.connect(process.env.MONGO_URI);
  const updatedUsers = await User.find({ _id: { $in: userIds } }).lean();

  let writtenCount = 0;
  let lostCount = 0;

  for (const u of updatedUsers) {
    const currentTs = u.lastLoginAt ? new Date(u.lastLoginAt).getTime() : 0;
    const initialTs = baselineTimestamps.get(String(u._id)) || 0;
    if (currentTs > initialTs) {
      writtenCount++;
    } else {
      lostCount++;
    }
  }

  console.log('\n================================================================================');
  console.log('                   LASTLOGIN BUFFER LOSS TEST RESULTS                           ');
  console.log('================================================================================');
  console.table([
    {
      'Total Enqueued': userIds.length,
      'Written to Atlas': writtenCount,
      'Lost in Hard Crash': lostCount,
      'Loss Rate': `${((lostCount / userIds.length) * 100).toFixed(1)}%`,
      'Result': lostCount === userIds.length ? 'Expected: All 25 un-flushed updates lost' : 'Partial flush occurred'
    }
  ]);

  await mongoose.disconnect();
}

runKillLastLoginBufferTest().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
