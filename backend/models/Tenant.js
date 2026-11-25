const mongoose = require('mongoose');
const logger = require('../utils/logger');

const tenantSchema = new mongoose.Schema({
  // Basic Info
  name: { type: String, required: true },
  subdomain: { type: String, required: true, unique: true, lowercase: true },
  domain: { type: String, unique: true, sparse: true },
  domainVerified: { type: Boolean, default: false },
  domainVerifiedAt: Date,

  // Contact Info
  contact: {
    email: { type: String, required: true },
    phone: String,
    address: String,
    city: String,
    state: String,
    country: String,
    pincode: String
  },

  // Subscription
  subscription: {
    plan: {
      type: String,
      enum: ['free', 'basic', 'professional', 'enterprise'],
      default: 'free'
    },
    status: {
      type: String,
      enum: ['active', 'suspended', 'expired', 'trial'],
      default: 'trial'
    },
    startDate: { type: Date, default: Date.now },
    endDate: Date,
    trialEndsAt: { type: Date, default: () => new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
    // Razorpay specific
    razorpayCustomerId: String,
    razorpaySubscriptionId: String,
    billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
    autoRenew: { type: Boolean, default: true },
    lastPaymentId: String,
    lastPaymentDate: Date,
    nextBillingDate: Date
  },

  // Limits (cached from Plan for performance)
  limits: {
    maxStudents: { type: Number, default: 50 },
    maxTeachers: { type: Number, default: 5 },
    maxAdmins: { type: Number, default: 1 },
    maxStorageMB: { type: Number, default: 1024 },
    features: [String]
  },

  // Branding
  branding: {
    logo: String,
    primaryColor: { type: String, default: '#005c55' },
    secondaryColor: { type: String, default: '#1d4ed8' },
    accentColor: { type: String, default: '#005c55' },
    institutionName: String,
    welcomeMessage: String,
    customMessage: String,
    bannerImage: String,
    favicon: String,
    loginBackground: String,
    loginOverlayOpacity: { type: Number, default: 0.65 },
    loginLayout: { type: String, enum: ['full', 'split'], default: 'full' },
    watermarkImage: String,
    socialLinks: {
      website: String,
      twitter: String,
      linkedin: String,
      supportEmail: String,
      supportPhone: String,
    },
  },

  // College Compliance & Accreditation (Item 12)
  collegeMetadata: {
    institutionType: { type: String, enum: ['govt', 'private', 'autonomous', 'deemed', 'other'], default: 'private' },
    ugcCode: { type: String, trim: true, default: '' },
    naacGrade: { type: String, trim: true, default: '' },
    nirfEligible: { type: Boolean, default: false },
    aicteApproved: { type: Boolean, default: false },
  },

  // Public Tenant Landing Page & Portal CMS
  landingPageConfig: {
    enabled: { type: Boolean, default: true },
    themeColors: {
      primary: { type: String, default: '#0f766e' },
      secondary: { type: String, default: '#047857' },
      accent: { type: String, default: '#2563eb' },
      heroTheme: { type: String, default: 'navy', enum: ['navy', 'emerald', 'slate', 'indigo', 'crimson'] },
    },
    sectionVisibility: {
      hero: { type: Boolean, default: true },
      stats: { type: Boolean, default: true },
      about: { type: Boolean, default: true },
      programs: { type: Boolean, default: true },
      highlights: { type: Boolean, default: true },
      admissions: { type: Boolean, default: true },
      contact: { type: Boolean, default: true },
    },
    customBadge: { type: String, default: 'Admissions Open for Academic Year 2026-27' },
    heroTitle: { type: String, default: '' },
    heroSubtitle: { type: String, default: '' },
    aboutHtml: { type: String, default: '' },
    programsOffered: [{
      title: { type: String, required: true },
      degree: { type: String, default: 'Undergraduate' },
      duration: { type: String, default: '4 Years' },
      seats: { type: Number, default: 60 },
      eligibility: { type: String, default: '10+2 with Science stream or equivalent' },
      isActive: { type: Boolean, default: true },
    }],
    admissionsOpen: { type: Boolean, default: true },
    admissionsNotice: { type: String, default: 'Applications for the upcoming Academic Year are now open. Apply online.' },
    highlights: [{
      icon: { type: String, default: 'GraduationCap' },
      title: { type: String, required: true },
      description: { type: String, default: '' },
    }],
    galleryImages: [{ type: String }],
    contactPhone: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    campusAddress: { type: String, default: '' },
    layoutConfig: {
      navbarHeight: { type: String, default: 'compact', enum: ['compact', 'standard', 'spacious'] },
      heroLayout: { type: String, default: 'editorial', enum: ['editorial', 'centered', 'split'] },
      heroPadding: { type: String, default: 'standard', enum: ['tight', 'standard', 'spacious'] },
      contentWidth: { type: String, default: 'standard', enum: ['narrow', 'standard', 'wide'] },
      sectionSpacing: { type: String, default: 'standard', enum: ['compact', 'standard', 'spacious'] },
    },
    navbarConfig: {
      brandTitleOverride: { type: String, default: '' },
      brandSubtitleOverride: { type: String, default: '' },
      showNaacBadge: { type: Boolean, default: true },
      ctaButtonText: { type: String, default: 'Apply Online' },
      loginButtonText: { type: String, default: 'Sign In' },
    },
    aboutConfig: {
      badgeText: { type: String, default: 'About Our Institution' },
      title: { type: String, default: 'Inspiring Academic Excellence, Innovation & Character' },
      paragraphs: [{ type: String }],
      checklist: [{
        text: { type: String, required: true },
        icon: { type: String, default: 'CheckCircle2' },
      }],
      deanCard: {
        type: mongoose.Schema.Types.Mixed,
        default: {
          title: 'Academic Leadership',
          subtitle: 'Office of the Provost & Dean',
          quote: 'Our educational philosophy marries uncompromising mathematical and engineering rigor with practical societal impact, cultivating graduates who lead with competence and conscience.',
          author: 'Board of Academic Governors',
          footnote: 'EST. 1994',
        },
      },
    },
    programsTitle: { type: String, default: 'Academic Programs & Research Curricula' },
    programsSubtitle: { type: String, default: 'Rigorous outcome-based degree programs engineered to produce pioneering technologists, leaders, and thinkers.' },
    highlightsTitle: { type: String, default: 'Why Pioneers Choose AttendEase' },
    highlightsSubtitle: { type: String, default: 'Engineered for high-performing scholars seeking research depth and industry impact.' },
    colloquiumsTitle: { type: String, default: 'Academic Colloquiums & Campus News' },
    colloquiumsSubtitle: { type: String, default: 'Stay informed with scholarly conferences, lecture series, and university announcements.' },
    admissionsTitle: { type: String, default: 'Ready to Shape Your Future?' },
    admissionsNotice: { type: String, default: '' },
    contactTitle: { type: String, default: 'Location & Institutional Secretariat' },
    contactSubtitle: { type: String, default: '' },
    customFieldsConfig: [{
      fieldKey: { type: String, required: true },
      label: { type: String, required: true },
      fieldType: {
        type: String,
        enum: ['text', 'number', 'select', 'date', 'boolean', 'textarea'],
        default: 'text',
      },
      required: { type: Boolean, default: false },
      options: [{ type: String }],
      placeholder: { type: String, default: '' },
      helpText: { type: String, default: '' },
    }],
    // In-Place Visual Canvas No-Code Extensions
    sectionOrder: [{ type: String }],
    sectionStyles: { type: mongoose.Schema.Types.Mixed, default: {} },
    institutionalStanding: { type: mongoose.Schema.Types.Mixed, default: {} },
    customSections: [{ type: mongoose.Schema.Types.Mixed }],
    complianceBadges: [{ type: String }],
    cmsAssets: [{
      assetId: { type: String, required: true },
      url: { type: String, required: true },
      filename: { type: String, required: true },
      sizeBytes: { type: Number, default: 0 },
      mimetype: { type: String, default: 'image/jpeg' },
      uploadedAt: { type: Date, default: Date.now },
    }],
  },

  // Institutional Intelligence & Accreditation Compliance Config
  accreditationConfig: {
    naacCycle: { type: String, default: 'Cycle 2' },
    targetGrade: { type: String, default: 'A++' },
    ssrSubmissionYear: { type: Number, default: 2026 },
    qualitativeSelfAudit: {
      curricularAspects: { type: Number, default: 3.8 },
      teachingLearning: { type: Number, default: 3.9 },
      researchInnovation: { type: Number, default: 3.7 },
      infrastructureResources: { type: Number, default: 3.85 },
      studentSupportProgression: { type: Number, default: 3.75 },
      governanceLeadership: { type: Number, default: 3.9 },
      institutionalValues: { type: Number, default: 3.95 },
    },
    supportingDocuments: [{
      criterionNumber: { type: Number, required: true },
      title: { type: String, required: true },
      fileUrl: { type: String, required: true },
      uploadedAt: { type: Date, default: Date.now },
    }],
  },

  // Institutional Identity & Account Provisioning Configuration
  identityConfig: {
    enabled: { type: Boolean, default: false },
    identityMode: { type: String, enum: ['simulated', 'production'], default: 'simulated' },
    provider: { type: String, enum: ['simulated', 'google_workspace', 'microsoft_365'], default: 'simulated' },
    primaryDomain: { type: String, trim: true, lowercase: true, default: '' },
    authorizedDomains: [{ type: String, trim: true, lowercase: true }],
    studentUsernamePattern: { type: String, default: '{firstName}.{lastName}' },
    facultyUsernamePattern: { type: String, default: '{firstName}.{lastName}' },
    staffUsernamePattern: { type: String, default: '{firstName}.{lastName}' },
    collisionStrategy: {
      type: String,
      enum: ['append_admission_number', 'append_numeric_suffix', 'append_department', 'fail_and_alert'],
      default: 'append_admission_number',
    },
    studentProvisioning: { type: Boolean, default: true },
    facultyProvisioning: { type: Boolean, default: true },
    staffProvisioning: { type: Boolean, default: false },
    graduationPolicy: { type: String, enum: ['retain', 'suspend', 'alumni_domain'], default: 'suspend' },
    departurePolicy: { type: String, enum: ['suspend', 'delete'], default: 'suspend' },
    notifyPersonalEmailOnProvision: { type: Boolean, default: true },
    providerCredentialsEncrypted: { type: String, default: null },
    providerConfig: {
      tenantDirectoryId: { type: String, default: '' },
      serviceAccountEmail: { type: String, default: '' },
      domainVerified: { type: Boolean, default: false },
      lastVerifiedAt: { type: Date, default: null },
      lastSyncAt: { type: Date, default: null },
    },
    simulationSettings: {
      simulateFailureRate: { type: Number, default: 0, min: 0, max: 100 },
      failureType: { type: String, enum: ['none', 'duplicate', 'timeout', 'permission', 'rate_limit'], default: 'none' },
      latencyMs: { type: Number, default: 120 },
    },
  },

  // Settings
  settings: {
    language: { type: String, default: 'en' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    academicYearStart: Date,
    academicYearEnd: Date,
    enableParentPortal: { type: Boolean, default: false },
    campusAccess: {
      enabled: { type: Boolean, default: true },
      requireEntryPass: { type: Boolean, default: true },
      antiPassback: { type: Boolean, default: true },
      passValiditySeconds: { type: Number, default: 30 },
      cooldownMinutes: { type: Number, default: 2 },
      allowedGates: [{ type: String, trim: true }],
      trackFacultyGateAccess: { type: Boolean, default: false },
      autoMentorReminder: { type: Boolean, default: false },
      consecutiveAbsenceThreshold: { type: Number, default: 3 },
    },
    enableOnlinePayments: { type: Boolean, default: false },
    lateFeePerDay: { type: Number, default: 1000 }, // INR per day after due date
    // Per-tenant feature flags (Item #13)
    featureFlags: { type: Map, of: Boolean, default: () => new Map() },
    // Academic structure / semester rules
    semesterStructure: {
      semestersPerYear: { type: Number, default: 2, enum: [1, 2] }, // 1 year = N semesters (default 2)
      autoPromote: { type: Boolean, default: true },               // auto-compute next semester on date rollover
      academicStartMonth: { type: Number, default: 5 },            // 0=Jan .. 5=Jun .. 11=Dec
    },
    // Exam structure (Enterprise only) — configurable exam types + shifts
    examStructure: {
      examTypes: [{
        name: { type: String, required: true },
        code: { type: String, required: true },
        defaultDuration: { type: Number, default: 75 },
        defaultMaxMarks: { type: Number, default: null },
        isActive: { type: Boolean, default: true },
      }],
      shifts: [{
        name: { type: String, required: true },
        startTime: { type: String, required: true },
        endTime: { type: String, required: true },
        isActive: { type: Boolean, default: true },
      }],
    },
    // Exam periods — manually defined by admin
    examPeriods: [{
      name: { type: String, required: true },
      examTypeCode: { type: String },
      startDate: { type: Date, required: true },
      endDate: { type: Date, required: true },
      isActive: { type: Boolean, default: true },
    }],
    // Automated notification policies & thresholds per tenant
    automatedNotifications: {
      enableAbsenceEscalations: { type: Boolean, default: true },
      consecutiveAbsenceStreak: { type: Number, default: 3 },
      enableLowAttendanceWarning: { type: Boolean, default: true },
      lowAttendanceThreshold: { type: Number, default: 75 },
      enableParentEmailNotifications: { type: Boolean, default: true },
      enableAdminEscalations: { type: Boolean, default: true },
      enableProxyAlerts: { type: Boolean, default: true },
      proxyThresholdCount: { type: Number, default: 40 },
      enablePromotionScannerAlerts: { type: Boolean, default: true },
      enableFeeDueReminders: { type: Boolean, default: true },
      enableExamScheduleAlerts: { type: Boolean, default: true },
    },
    // Biometric & Face Recognition Configuration (H6)
    biometricSettings: {
      faceMatchThreshold: { type: Number, default: 0.42, min: 0.25, max: 0.75 },
      requireLiveness: { type: Boolean, default: true },
      allowTeacherReEnrollment: { type: Boolean, default: true },
    },
    // Institutional Fee Lifecycle & Fine Policy (Phase 11)
    feeSettings: {
      gracePeriodDays: { type: Number, default: 7 },
      finePerDay: { type: Number, default: 50 },
      maxFineCap: { type: Number, default: 2000 },
      defaultInstalments: { type: Number, enum: [1, 2, 3], default: 2 },
      currency: { type: String, default: "INR" },
      receiptPrefix: { type: String, default: "RCP" },
      enableInstalments: { type: Boolean, default: true },
    },
    // Customizable Email & Notice Templates per tenant
    emailTemplates: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    // Campus-specific scheduled maintenance mode
    maintenance: {
      isEnabled: { type: Boolean, default: false },
      title: { type: String, default: 'Campus Scheduled Maintenance' },
      startAt: { type: Date, default: null },
      endAt: { type: Date, default: null },
      message: {
        type: String,
        default: 'This campus portal is currently undergoing scheduled maintenance. Please check back shortly.',
      },
      notifiedAt: { type: Date, default: null },
      updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    // Campus-designated Lead Solutions Architect / Technical Lead (Self-Service)
    technicalLead: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      customRoleId: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomRole', default: null },
      title: { type: String, default: 'Lead Solutions Architect' },
      emergencyPhone: { type: String, default: '' },
      slackChannel: { type: String, default: '' },
      officeHours: { type: String, default: 'Mon - Fri, 9:00 AM - 6:00 PM IST' },
      assignedAt: { type: Date, default: null },
      assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
  },

  // Stats (denormalized for quick access)
  stats: {
    totalStudents: { type: Number, default: 0 },
    totalTeachers: { type: Number, default: 0 },
    totalAdmins: { type: Number, default: 0 },
    totalSubjects: { type: Number, default: 0 },
    storageUsedMB: { type: Number, default: 0 }
  },

  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  resellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  customDomain: { type: String, trim: true, lowercase: true, default: null },
  sslEnabled: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  isDemo: { type: Boolean, default: false },
  isSandbox: { type: Boolean, default: false },
  deletedAt: Date

}, { timestamps: true });

// Indexes
tenantSchema.index({ subdomain: 1 });
tenantSchema.index({ domain: 1 });
tenantSchema.index({ isDemo: 1 });
tenantSchema.index({ 'subscription.status': 1 });
tenantSchema.index({ 'subscription.endDate': 1 });

// ========== ADD THE updateStats METHOD ==========
/**
 * Update tenant statistics by counting documents from related collections
 * This denormalizes counts for performance optimization
 */
tenantSchema.methods.updateStats = async function () {
  try {
    logger.debug(`Updating stats for tenant: ${this.name}`);

    // Import models dynamically to avoid circular dependencies
    const User = mongoose.model('User');

    // Get counts for different roles
    const [studentCount, teacherCount, adminCount] = await Promise.all([
      User.countDocuments({
        tenantId: this._id,
        role: 'student',
        isActive: { $ne: false }
      }),
      User.countDocuments({
        tenantId: this._id,
        role: 'teacher',
        isActive: { $ne: false }
      }),
      User.countDocuments({
        tenantId: this._id,
        role: 'admin',
        isActive: { $ne: false }
      })
    ]);

    // Update stats
    this.stats.totalStudents = studentCount;
    this.stats.totalTeachers = teacherCount;
    this.stats.totalAdmins = adminCount;

    // If you have Subject or Course model, update those too
    try {
      const Subject = mongoose.model('Subject');
      const subjectCount = await Subject.countDocuments({
        tenantId: this._id,
        isActive: { $ne: false }
      });
      this.stats.totalSubjects = subjectCount;
    } catch (err) {
      // Subject model might not exist yet, skip gracefully
      logger.debug('Subject model not found, skipping subject count');
    }

    // Update the updatedAt timestamp
    this.updatedAt = new Date();

    // Save the tenant document
    await this.save();

    logger.debug(`Stats updated for tenant ${this.name}`, {
      students: studentCount,
      teachers: teacherCount,
      admins: adminCount
    });

    return this;
  } catch (error) {
    logger.error(`Error updating stats for tenant ${this._id}`, { error: error.message });
    throw error;
  }
};

tenantSchema.statics.updateAllStats = async function () {
  try {
    const tenants = await this.find({ isActive: true });
    logger.info(`Updating stats for ${tenants.length} tenants`);
    const results = await Promise.all(tenants.map(tenant => tenant.updateStats()));
    logger.info(`Stats updated for ${results.length} tenants`);
    return results;
  } catch (error) {
    logger.error('Error updating all tenant stats', { error: error.message });
    throw error;
  }
};
tenantSchema.pre('save', function (next) {
  // Ensure stats object exists
  if (!this.stats) {
    this.stats = {
      totalStudents: 0,
      totalTeachers: 0,
      totalAdmins: 0,
      totalSubjects: 0,
      storageUsedMB: 0
    };
  }

  // Ensure limits object exists with defaults
  if (!this.limits) {
    this.limits = {
      maxStudents: 50,
      maxTeachers: 5,
      maxAdmins: 1,
      maxStorageMB: 1024,
      features: []
    };
  }

  next();
});

// ========== ADD POST-SAVE HOOK FOR INITIAL STATS UPDATE ==========
tenantSchema.post('save', async function (doc, next) {
  // If this is a new tenant, initialize stats
  if (doc.isNew) {
    try {
      logger.debug(`New tenant created, initializing stats for: ${doc.name}`);
      await doc.updateStats();
    } catch (error) {
      logger.error('Error initializing tenant stats', { error: error.message });
    }
  }
  next();
});

module.exports = mongoose.model('Tenant', tenantSchema);