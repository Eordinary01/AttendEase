/**
 * MongoDB Atlas Performance & Latency Diagnostic Tool
 *
 * Measures:
 * 1. Base WAN Ping / Round-Trip Latency to Atlas (db.admin().ping())
 * 2. User Document Byte Size & Sub-Array Breakdown (BSON / JSON)
 * 3. Atlas Execution Plan & Internal Engine Time (explain('executionStats'))
 * 4. Pure Database Concurrency Scaling Curve (1, 10, 25, 50 concurrent reads & writes)
 *
 * Non-intrusive, read-only on users, and test token writes are immediately cleaned up.
 */

const mongoose = require('mongoose');
const path = require('path');
const BSON = require('bson');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const MONGO_URI = process.env.MONGO_URI;

function calcPercentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

async function run() {
  console.log('========================================================================');
  console.log('       MONGODB ATLAS DATABASE & NETWORK PERFORMANCE DIAGNOSTIC         ');
  console.log('========================================================================\n');

  console.log('Connecting to MongoDB Atlas...');
  const tConn = Date.now();
  await mongoose.connect(MONGO_URI, {
    maxPoolSize: 50,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 30000,
    socketTimeoutMS: 45000,
  });
  console.log(`Connected in ${Date.now() - tConn}ms to ${mongoose.connection.host}\n`);

  const db = mongoose.connection.db;

  // -------------------------------------------------------------------------
  // STEP 1: PURE NETWORK PING LATENCY (Zero Disk I/O, Pure TLS WAN Roundtrip)
  // -------------------------------------------------------------------------
  console.log('------------------------------------------------------------------------');
  console.log('STEP 1: Measuring Pure Network Ping / Round-Trip Latency (15 samples)...');
  console.log('------------------------------------------------------------------------');

  const pingTimes = [];
  for (let i = 0; i < 15; i++) {
    const t0 = process.hrtime();
    await db.admin().ping();
    const diff = process.hrtime(t0);
    pingTimes.push(diff[0] * 1000 + diff[1] / 1e6);
  }

  const pingMin = Math.min(...pingTimes).toFixed(1);
  const pingAvg = (pingTimes.reduce((a, b) => a + b, 0) / pingTimes.length).toFixed(1);
  const pingP50 = calcPercentile(pingTimes, 50).toFixed(1);
  const pingP95 = calcPercentile(pingTimes, 95).toFixed(1);
  const pingMax = Math.max(...pingTimes).toFixed(1);

  console.log(`WAN TLS Roundtrip: Min=${pingMin}ms | Avg=${pingAvg}ms | P50=${pingP50}ms | P95=${pingP95}ms | Max=${pingMax}ms\n`);

  // -------------------------------------------------------------------------
  // STEP 2: USER DOCUMENT SIZE & FIELD BREAKDOWN
  // -------------------------------------------------------------------------
  console.log('------------------------------------------------------------------------');
  console.log('STEP 2: Analyzing Real User Document Payload Sizes (BSON & JSON)...');
  console.log('------------------------------------------------------------------------');

  const sampleUsers = await db.collection('users').find({}).limit(10).toArray();
  if (sampleUsers.length > 0) {
    const docSizes = sampleUsers.map((u) => {
      const bsonSize = BSON.calculateObjectSize(u);
      const jsonSize = Buffer.byteLength(JSON.stringify(u), 'utf8');
      const subjectAttendanceBytes = u.subjectAttendance ? Buffer.byteLength(JSON.stringify(u.subjectAttendance), 'utf8') : 0;
      const assignedSubjectsBytes = u.assignedSubjects ? Buffer.byteLength(JSON.stringify(u.assignedSubjects), 'utf8') : 0;
      return {
        role: u.role,
        email: u.email,
        bsonSize: `${(bsonSize / 1024).toFixed(2)} KB`,
        jsonSize: `${(jsonSize / 1024).toFixed(2)} KB`,
        subjectAttendance: `${(subjectAttendanceBytes / 1024).toFixed(2)} KB`,
        assignedSubjects: `${(assignedSubjectsBytes / 1024).toFixed(2)} KB`,
      };
    });
    console.table(docSizes);
  } else {
    console.log('No user documents found to inspect.');
  }

  // -------------------------------------------------------------------------
  // STEP 3: ATLAS QUERY PLAN & EXECUTION STATS (explain)
  // -------------------------------------------------------------------------
  console.log('\n------------------------------------------------------------------------');
  console.log('STEP 3: Running explain("executionStats") for User.findOne()...');
  console.log('------------------------------------------------------------------------');

  const testUser = sampleUsers[0];
  const query = { email: testUser.email, tenantId: testUser.tenantId };

  const explain = await db.collection('users').find(query).explain('executionStats');
  const executionStats = explain.executionStats;
  const winningPlan = explain.queryPlanner.winningPlan;

  console.log(`Target Query: ${JSON.stringify(query)}`);
  console.log(`Winning Stage: ${winningPlan.stage || winningPlan.inputStage?.stage}`);
  console.log(`Index Used: ${winningPlan.inputStage?.indexName || winningPlan.indexName || 'NONE (COLLSCAN)'}`);
  console.log(`Atlas Execution Time (Internal): ${executionStats.executionTimeMillis} ms`);
  console.log(`Documents Examined: ${executionStats.totalDocsExamined}`);
  console.log(`Keys (Index Entries) Examined: ${executionStats.totalKeysExamined}`);
  console.log(`Documents Returned: ${executionStats.nReturned}`);
  console.log(`Execution Success: ${executionStats.executionSuccess}\n`);

  // -------------------------------------------------------------------------
  // STEP 4: CONCURRENT DATABASE LATENCY CURVE (1, 10, 25, 50 Concurrency)
  // -------------------------------------------------------------------------
  console.log('------------------------------------------------------------------------');
  console.log('STEP 4: Testing Pure MongoDB Concurrency Scaling (Node ➔ Atlas WAN)');
  console.log('Testing User.findOne() and RefreshToken.insertOne() at [1, 10, 25, 50] Concurrency...');
  console.log('------------------------------------------------------------------------\n');

  async function testReadConcurrency(level, iterations = 50) {
    const latencies = [];
    const pool = [];

    for (let c = 0; c < level; c++) {
      pool.push((async () => {
        const count = Math.ceil(iterations / level);
        for (let i = 0; i < count; i++) {
          const t0 = process.hrtime();
          await db.collection('users').findOne({ email: testUser.email, tenantId: testUser.tenantId });
          const diff = process.hrtime(t0);
          latencies.push(diff[0] * 1000 + diff[1] / 1e6);
        }
      })());
    }

    await Promise.all(pool);
    return {
      Concurrency: level,
      Queries: latencies.length,
      'P50 (ms)': calcPercentile(latencies, 50).toFixed(1),
      'P90 (ms)': calcPercentile(latencies, 90).toFixed(1),
      'P95 (ms)': calcPercentile(latencies, 95).toFixed(1),
      'Max (ms)': Math.max(...latencies).toFixed(1),
    };
  }

  async function testWriteConcurrency(level, iterations = 50) {
    const latencies = [];
    const pool = [];
    const insertedIds = [];

    for (let c = 0; c < level; c++) {
      pool.push((async () => {
        const count = Math.ceil(iterations / level);
        for (let i = 0; i < count; i++) {
          const t0 = process.hrtime();
          const res = await db.collection('refreshtokens').insertOne({
            tokenHash: 'diag_' + Math.random().toString(36),
            userId: testUser._id,
            tenantId: testUser.tenantId,
            expiresAt: new Date(Date.now() + 60000),
            revoked: false,
            deviceFingerprint: 'diag-test',
            createdAt: new Date(),
          });
          const diff = process.hrtime(t0);
          latencies.push(diff[0] * 1000 + diff[1] / 1e6);
          insertedIds.push(res.insertedId);
        }
      })());
    }

    await Promise.all(pool);

    // Immediate cleanup
    await db.collection('refreshtokens').deleteMany({ _id: { $in: insertedIds } });

    return {
      Concurrency: level,
      Writes: latencies.length,
      'P50 (ms)': calcPercentile(latencies, 50).toFixed(1),
      'P90 (ms)': calcPercentile(latencies, 90).toFixed(1),
      'P95 (ms)': calcPercentile(latencies, 95).toFixed(1),
      'Max (ms)': Math.max(...latencies).toFixed(1),
    };
  }

  const readResults = [];
  const writeResults = [];

  for (const conc of [1, 10, 25, 50]) {
    readResults.push(await testReadConcurrency(conc, 50));
    writeResults.push(await testWriteConcurrency(conc, 50));
  }

  console.log('>>> PURE READ CONCURRENCY (User.findOne) <<<');
  console.table(readResults);

  console.log('\n>>> PURE WRITE CONCURRENCY (RefreshToken.insertOne) <<<');
  console.table(writeResults);

  console.log('\n========================================================================');
  console.log('                          DIAGNOSTIC COMPLETE                           ');
  console.log('========================================================================\n');

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Diagnostic error:', err);
  process.exit(1);
});
