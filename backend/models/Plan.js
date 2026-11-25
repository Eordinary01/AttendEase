const mongoose = require("mongoose");

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    description: String,

    pricing: {
      monthly: { type: Number, required: true },
      yearly: { type: Number, required: true },
      currency: { type: String, default: "INR" },
    },

    razorpay: {
      monthlyPlanId: String,
      yearlyPlanId: String,
      productId: String,
    },

    limits: {
      maxStudents: Number,
      maxTeachers: Number,
      maxAdmins: Number,
      maxStorageMB: Number,
      maxAPIcallsPerDay: { type: Number, default: 10000 },
    },

    features: [
      {
        code: String,
        name: String,
        description: String,
        included: Boolean,
      },
    ],

    modules: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    isPopular: { type: Boolean, default: false },
  },
  { timestamps: true, minimize: false },
);

// Predefined plans
const defaultPlans = [
  {
    code: "free",
    name: "Free",
    pricing: { monthly: 0, yearly: 0 },
    limits: {
      maxStudents: 50,
      maxTeachers: 5,
      maxAdmins: 1,
      maxStorageMB: 1024,
    },
  },
  {
    code: "basic",
    name: "Basic",
    pricing: { monthly: 999, yearly: 9588 },
    limits: {
      maxStudents: 200,
      maxTeachers: 20,
      maxAdmins: 3,
      maxStorageMB: 10240,
    },
  },
  {
    code: "professional",
    name: "Professional",
    pricing: { monthly: 2499, yearly: 23988 },
    limits: {
      maxStudents: 1000,
      maxTeachers: 100,
      maxAdmins: 10,
      maxStorageMB: 51200,
    },
  },
  {
    code: "enterprise",
    name: "Enterprise",
    pricing: { monthly: 4999, yearly: 47988 },
    limits: {
      maxStudents: 10000,
      maxTeachers: 1000,
      maxAdmins: 50,
      maxStorageMB: 512000,
    },
  },
];

planSchema.methods.getRazorpayPlanId = function (billingCycle) {
  if (billingCycle === "monthly") {
    return this.razorpay.monthlyPlanId;
  } else if (billingCycle === "yearly") {
    return this.razorpay.yearlyPlanId;
  }
  return null;
};

module.exports = mongoose.model("Plan", planSchema);
