const mongoose = require('mongoose');
require('dotenv').config();

async function clean() {
  await mongoose.connect(process.env.MONGO_URI);
  const r1 = await mongoose.connection.db.collection('apilogs').deleteMany({
    description: { $regex: '^Benchmark' }
  });
  console.log('Cleaned apilogs:', r1.deletedCount);
  const r2 = await mongoose.connection.db.collection('refreshtokens').deleteMany({
    deviceFingerprint: { $regex: '^bench' }
  });
  console.log('Cleaned refreshtokens:', r2.deletedCount);
  await mongoose.disconnect();
}

clean().catch(console.error);
