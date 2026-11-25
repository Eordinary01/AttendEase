const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const Plan = require('../models/Plan');

async function syncPricing() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB successfully.');

  const updates = [
    {
      code: 'free',
      pricing: { monthly: 0, yearly: 0, currency: 'INR' },
      isPopular: false,
      sortOrder: 1,
      description: 'For testing and small community setups',
    },
    {
      code: 'basic',
      pricing: { monthly: 199, yearly: 1999, currency: 'INR' },
      isPopular: false,
      sortOrder: 2,
      description: 'For small schools & coaching institutes',
    },
    {
      code: 'professional',
      pricing: { monthly: 599, yearly: 5999, currency: 'INR' },
      isPopular: true,
      sortOrder: 3,
      description: 'For standard universities & colleges',
    },
    {
      code: 'enterprise',
      pricing: { monthly: 2499, yearly: 24999, currency: 'INR' },
      isPopular: false,
      sortOrder: 4,
      description: 'For university networks & institutes',
    },
  ];

  for (const item of updates) {
    const res = await Plan.updateOne(
      { code: item.code },
      {
        $set: {
          pricing: item.pricing,
          isPopular: item.isPopular,
          sortOrder: item.sortOrder,
          description: item.description,
        },
      }
    );
    console.log(`Plan [${item.code}]: matched ${res.matchedCount}, modified ${res.modifiedCount}`);
  }

  try {
    const cache = require('../middleware/cache');
    await cache.delPattern('plan:*');
    await cache.delPattern('billing:plans:*');
    await cache.delPattern('upgrade-plan:*');
    console.log('Redis plan caches successfully invalidated.');
  } catch (err) {
    console.log('Cache invalidation note:', err.message);
  }

  const allPlans = await Plan.find({ isActive: true })
    .sort({ sortOrder: 1 })
    .lean();

  console.log('\n--- VERIFIED ACTIVE PLANS IN MONGODB ---');
  allPlans.forEach((p) => {
    console.log(`- ${p.name} (${p.code}): ₹${p.pricing.monthly}/mo, ₹${p.pricing.yearly}/yr (isPopular: ${p.isPopular})`);
  });

  await mongoose.disconnect();
  console.log('\nSync completed.');
  process.exit(0);
}

syncPricing().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
