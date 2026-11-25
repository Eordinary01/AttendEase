/**
 * AttendEase Performance Index Migration Script
 * Ensures all high-frequency query indexes are registered in MongoDB
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Fee = require('../models/Fee');
const Enrollment = require('../models/Enrollment');
const Ticket = require('../models/Ticket');
const Alert = require('../models/Alert');
const Timetable = require('../models/Timetable');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/attendance_dev';

async function run() {
  console.log('🔧 Connecting to MongoDB...');
  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected. Synchronizing indexes across models...');

  const models = [
    { name: 'Attendance', model: Attendance },
    { name: 'User', model: User },
    { name: 'Fee', model: Fee },
    { name: 'Enrollment', model: Enrollment },
    { name: 'Ticket', model: Ticket },
    { name: 'Alert', model: Alert },
    { name: 'Timetable', model: Timetable },
  ];

  for (const { name, model } of models) {
    try {
      await model.createIndexes();
      const indexes = await model.collection.getIndexes();
      console.log(`✔ [${name}] Indexed successfully (${Object.keys(indexes).length} indexes present)`);
    } catch (err) {
      console.error(`❌ [${name}] Error building indexes:`, err.message);
    }
  }

  console.log('🚀 Index migration completed successfully.');
  await mongoose.disconnect();
  process.exit(0);
}

run().catch((err) => {
  console.error('Fatal index migration error:', err);
  process.exit(1);
});
