/**
 * AttendEase Institutional Identity & Provisioning Orchestrator Service
 *
 * Automates account creation, external directory provisioning, lifecycle state changes,
 * and dual-email coordination (personalEmail vs collegeEmail).
 */

const Tenant = require('../../models/Tenant');
const User = require('../../models/User');
const Enrollment = require('../../models/Enrollment');
const InstitutionalIdentity = require('../../models/InstitutionalIdentity');
const { generateInstitutionalEmail } = require('./emailUsernameGenerator');
const { getIdentityProviderForTenant } = require('./providers');
const eventBus = require('../../events/eventBus');
const logger = require('../../utils/logger');
const { addEmailJob } = require('../../utils/queue');

class IdentityProvisioningService {
  /**
   * Helper to ensure tenant identity configuration is loaded with sensible fallbacks
   */
  static async getTenantConfig(tenantId) {
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      throw new Error(`Tenant "${tenantId}" not found for identity provisioning`);
    }

    const cfg = tenant.identityConfig || {};
    const effectiveDomain = cfg.primaryDomain || `${tenant.subdomain}.attendease.edu`;

    return {
      tenant,
      cfg,
      domain: effectiveDomain,
      studentPattern: cfg.studentUsernamePattern || '{firstName}.{lastName}',
      facultyPattern: cfg.facultyUsernamePattern || '{firstName}.{lastName}',
      collisionStrategy: cfg.collisionStrategy || 'append_admission_number',
      studentProvisioning: cfg.studentProvisioning !== false,
      facultyProvisioning: cfg.facultyProvisioning !== false,
      notifyPersonalEmail: cfg.notifyPersonalEmailOnProvision !== false,
    };
  }

  /**
   * Generates a preview of the proposed institutional email without persisting anything
   */
  static async generatePreviewEmail({ tenantId, firstName, lastName, rollNo, admissionNumber, department, role = 'student' }) {
    const { tenant, domain, studentPattern, facultyPattern, collisionStrategy } = await this.getTenantConfig(tenantId);
    const pattern = role === 'teacher' || role === 'faculty' ? facultyPattern : studentPattern;

    const checkAvailabilityFn = async (candidateEmail) => {
      const existingInDb = await InstitutionalIdentity.findOne({ tenantId, collegeEmail: candidateEmail });
      return !existingInDb;
    };

    return generateInstitutionalEmail({
      firstName,
      lastName,
      rollNo,
      admissionNumber,
      department,
      pattern,
      domain,
      collisionStrategy,
      checkAvailabilityFn,
    });
  }

  /**
   * Provisions an institutional identity for an enrolled / admitted student
   */
  static async provisionStudentAccount({
    tenantId,
    user,
    admissionApplicationId = null,
    enrollmentId = null,
    operatorId = null,
  }) {
    if (!user || !user._id) {
      throw new Error('Valid User document is required for identity provisioning');
    }

    const { tenant, cfg, domain, studentPattern, collisionStrategy, studentProvisioning, notifyPersonalEmail } =
      await this.getTenantConfig(tenantId);

    // 1. Idempotency Check: check if identity already exists for this user
    let identity = await InstitutionalIdentity.findOne({ tenantId, userId: user._id });
    if (identity && identity.provisioningStatus === 'provisioned') {
      logger.info(`Student identity already provisioned for user ${user._id} (${identity.collegeEmail})`);
      return identity;
    }

    const personalEmail = (user.personalEmail || user.email || '').toLowerCase().trim();
    if (!personalEmail) {
      throw new Error(`User ${user._id} must have a valid personal email for account activation`);
    }

    const provider = getIdentityProviderForTenant(tenant);
    const isSimulated = provider.getProviderCapabilities().isSimulated;

    try {
      // 2. Generate unique institutional email
      const checkAvailabilityFn = async (candidateEmail) => {
        const inDb = await InstitutionalIdentity.findOne({
          tenantId,
          collegeEmail: candidateEmail,
          userId: { $ne: user._id },
        });
        if (inDb) return false;
        return provider.checkUsernameAvailability(candidateEmail);
      };

      const nameTokens = (user.name || '').trim().split(' ');
      const fName = user.firstName || nameTokens[0] || 'student';
      const lName = user.lastName || nameTokens.slice(1).join(' ') || '';

      const generated = await generateInstitutionalEmail({
        firstName: fName,
        lastName: lName,
        rollNo: user.rollNo,
        admissionNumber: user.enrollmentNumber || user.rollNo,
        department: user.branch || user.courseName,
        pattern: studentPattern,
        domain,
        collisionStrategy,
        checkAvailabilityFn,
      });

      const collegeEmail = generated.email;

      // 3. Upsert InstitutionalIdentity in 'requested' state
      if (!identity) {
        identity = new InstitutionalIdentity({
          tenantId,
          userId: user._id,
          admissionApplicationId,
          enrollmentId,
          entityType: 'student',
          collegeEmail,
          personalEmail,
          provider: tenant.identityConfig?.provider || 'simulated',
          isSimulated,
          provisioningStatus: 'pending',
          provisioningStep: 'requested',
          operationHistory: [
            {
              action: 'generate_email',
              status: 'success',
              details: { proposedEmail: collegeEmail, attempts: generated.attempts, collided: generated.collided },
              operatorId,
            },
          ],
        });
      } else {
        identity.collegeEmail = collegeEmail;
        identity.personalEmail = personalEmail;
        identity.provisioningStatus = 'pending';
        identity.provisioningStep = 'requested';
      }

      await identity.save();

      // 4. Provision account in Directory Provider
      const providerResult = await provider.createUser({
        firstName: fName,
        lastName: lName,
        email: collegeEmail,
        personalEmail,
        role: 'student',
        department: user.branch || user.courseName,
        rollNo: user.rollNo,
      });

      // 5. Update Identity Record as 'provisioned'
      identity.externalUserId = providerResult.externalId || null;
      identity.provisioningStatus = 'provisioned';
      identity.provisioningStep = 'mailbox_ready';
      identity.lastSyncAt = new Date();
      identity.lastError = null;
      identity.operationHistory.push({
        action: 'directory_provision',
        status: 'success',
        details: { externalId: providerResult.externalId, provider: identity.provider },
        operatorId,
      });

      await identity.save();

      // 6. Synchronize User record with dual email fields (Primary email MUST be the college-assigned email)
      user.email = collegeEmail;
      user.collegeEmail = collegeEmail;
      user.personalEmail = personalEmail;
      await user.save();

      // 7. If enrollment record exists, sync both emails as well (Primary email is college-assigned)
      if (enrollmentId) {
        await Enrollment.findByIdAndUpdate(enrollmentId, {
          email: collegeEmail,
          collegeEmail,
          personalEmail,
          isRegistered: true,
          userId: user._id,
        });
      }

      // 8. Notify Student via Personal Email with welcome credentials
      if (notifyPersonalEmail) {
        try {
          await addEmailJob(
            {
              to: personalEmail,
              subject: `Welcome to ${tenant.name} — Your Official Campus Email: ${collegeEmail}`,
              html: `
                <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; padding: 24px;">
                  <h2 style="color: #0f766e; margin-top: 0;">Welcome to ${tenant.name}</h2>
                  <p>Dear ${user.name},</p>
                  <p>Your institutional student identity and official university email account have been successfully provisioned!</p>
                  
                  <div style="background-color: #f8fafc; border-left: 4px solid #0f766e; padding: 16px; margin: 20px 0; border-radius: 4px;">
                    <p style="margin: 0 0 8px 0;"><strong>Official Campus Email:</strong> <code style="font-size: 1.1em; color: #0f766e;">${collegeEmail}</code></p>
                    <p style="margin: 0 0 8px 0;"><strong>Roll Number:</strong> ${user.rollNo || 'N/A'}</p>
                    <p style="margin: 0;"><strong>Portal Login:</strong> https://${tenant.subdomain}.attendease.com/portal/${tenant.subdomain}</p>
                  </div>

                  <p>You may log in to the AttendEase campus portal using either your official campus email (<code>${collegeEmail}</code>) or your personal email (<code>${personalEmail}</code>).</p>
                  <p style="color: #64748b; font-size: 0.9em; margin-top: 30px;">This is an automated notification from AttendEase Institutional Identity Services on behalf of ${tenant.name}.</p>
                </div>
              `,
            },
            { tenantId, template: 'institutional_account_welcome' }
          );
        } catch (emailErr) {
          logger.warn('Failed to queue welcome email to personalEmail', { error: emailErr.message });
        }
      }

      // 9. Publish Domain Event
      eventBus.publish('identity.account_provisioned', {
        tenantId: String(tenantId),
        payload: {
          identityId: identity._id,
          userId: user._id,
          collegeEmail,
          personalEmail,
          entityType: 'student',
          isSimulated,
        },
      });

      return identity;
    } catch (err) {
      logger.error('provisionStudentAccount failed:', { error: err.message, userId: user._id });

      if (identity) {
        identity.provisioningStatus = 'failed';
        identity.lastError = {
          code: err.code || 'PROVISION_FAILED',
          message: err.message,
          timestamp: new Date(),
          attemptCount: (identity.lastError?.attemptCount || 0) + 1,
        };
        identity.operationHistory.push({
          action: 'directory_provision',
          status: 'failure',
          details: { error: err.message, code: err.code },
          operatorId,
        });
        await identity.save();
      }

      throw err;
    }
  }

  /**
   * Provisions an institutional identity for a teacher / faculty member
   */
  static async provisionFacultyAccount({ tenantId, user, operatorId = null }) {
    if (!user || !user._id) {
      throw new Error('Valid User document is required for faculty provisioning');
    }

    const { tenant, domain, facultyPattern, collisionStrategy, notifyPersonalEmail } =
      await this.getTenantConfig(tenantId);

    let identity = await InstitutionalIdentity.findOne({ tenantId, userId: user._id });
    if (identity && identity.provisioningStatus === 'provisioned') {
      return identity;
    }

    const personalEmail = (user.personalEmail || user.email || '').toLowerCase().trim();
    const provider = getIdentityProviderForTenant(tenant);
    const isSimulated = provider.getProviderCapabilities().isSimulated;

    try {
      const checkAvailabilityFn = async (candidateEmail) => {
        const inDb = await InstitutionalIdentity.findOne({
          tenantId,
          collegeEmail: candidateEmail,
          userId: { $ne: user._id },
        });
        if (inDb) return false;
        return provider.checkUsernameAvailability(candidateEmail);
      };

      const nameTokens = (user.name || '').trim().split(' ');
      const fName = user.firstName || nameTokens[0] || 'faculty';
      const lName = user.lastName || nameTokens.slice(1).join(' ') || '';

      const generated = await generateInstitutionalEmail({
        firstName: fName,
        lastName: lName,
        rollNo: user.rollNo || user.employeeId || '',
        department: user.department || user.specialization || '',
        pattern: facultyPattern,
        domain,
        collisionStrategy,
        checkAvailabilityFn,
      });

      const collegeEmail = generated.email;

      if (!identity) {
        identity = new InstitutionalIdentity({
          tenantId,
          userId: user._id,
          entityType: 'faculty',
          collegeEmail,
          personalEmail,
          provider: tenant.identityConfig?.provider || 'simulated',
          isSimulated,
          provisioningStatus: 'pending',
          provisioningStep: 'requested',
        });
      }

      await identity.save();

      const providerResult = await provider.createUser({
        firstName: fName,
        lastName: lName,
        email: collegeEmail,
        personalEmail,
        role: 'teacher',
        department: user.specialization || '',
      });

      identity.externalUserId = providerResult.externalId || null;
      identity.provisioningStatus = 'provisioned';
      identity.provisioningStep = 'mailbox_ready';
      identity.lastSyncAt = new Date();
      identity.lastError = null;
      identity.operationHistory.push({
        action: 'faculty_provision',
        status: 'success',
        details: { externalId: providerResult.externalId },
        operatorId,
      });

      await identity.save();

      user.collegeEmail = collegeEmail;
      user.personalEmail = personalEmail;
      await user.save();

      return identity;
    } catch (err) {
      if (identity) {
        identity.provisioningStatus = 'failed';
        identity.lastError = {
          code: err.code || 'PROVISION_FAILED',
          message: err.message,
          timestamp: new Date(),
          attemptCount: (identity.lastError?.attemptCount || 0) + 1,
        };
        await identity.save();
      }
      throw err;
    }
  }

  /**
   * Suspends an account in the directory provider and marks identity as suspended
   */
  static async suspendAccount({ tenantId, identityId, operatorId = null, reason = '' }) {
    const identity = await InstitutionalIdentity.findOne({ _id: identityId, tenantId });
    if (!identity) {
      throw new Error('Institutional Identity not found');
    }

    const tenant = await Tenant.findById(tenantId);
    const provider = getIdentityProviderForTenant(tenant);

    if (identity.externalUserId) {
      await provider.suspendUser(identity.externalUserId);
    }

    identity.provisioningStatus = 'suspended';
    identity.operationHistory.push({
      action: 'suspend',
      status: 'success',
      details: { reason },
      operatorId,
    });

    await identity.save();
    return identity;
  }

  /**
   * Reactivates a suspended identity
   */
  static async reactivateAccount({ tenantId, identityId, operatorId = null }) {
    const identity = await InstitutionalIdentity.findOne({ _id: identityId, tenantId });
    if (!identity) {
      throw new Error('Institutional Identity not found');
    }

    const tenant = await Tenant.findById(tenantId);
    const provider = getIdentityProviderForTenant(tenant);

    if (identity.externalUserId) {
      await provider.reactivateUser(identity.externalUserId);
    }

    identity.provisioningStatus = 'provisioned';
    identity.operationHistory.push({
      action: 'reactivate',
      status: 'success',
      details: {},
      operatorId,
    });

    await identity.save();
    return identity;
  }

  /**
   * Manually retries failed provisioning for an identity
   */
  static async retryProvisioning({ tenantId, identityId, operatorId = null }) {
    const identity = await InstitutionalIdentity.findOne({ _id: identityId, tenantId }).populate('userId');
    if (!identity) {
      throw new Error('Institutional Identity not found');
    }

    if (identity.entityType === 'student') {
      return this.provisionStudentAccount({
        tenantId,
        user: identity.userId,
        admissionApplicationId: identity.admissionApplicationId,
        enrollmentId: identity.enrollmentId,
        operatorId,
      });
    }

    return this.provisionFacultyAccount({
      tenantId,
      user: identity.userId,
      operatorId,
    });
  }

  /**
   * Bulk provisions a batch of student/faculty identities with preview and progress
   */
  static async processBulkProvisioning({ tenantId, userIds = [], operatorId = null }) {
    const users = await User.find({ _id: { $in: userIds }, tenantId });
    const results = {
      total: users.length,
      provisioned: 0,
      failed: 0,
      skipped: 0,
      details: [],
    };

    for (const u of users) {
      try {
        if (u.role === 'student') {
          const idDoc = await this.provisionStudentAccount({ tenantId, user: u, operatorId });
          results.provisioned += 1;
          results.details.push({ userId: u._id, email: idDoc.collegeEmail, status: 'success' });
        } else if (u.role === 'teacher') {
          const idDoc = await this.provisionFacultyAccount({ tenantId, user: u, operatorId });
          results.provisioned += 1;
          results.details.push({ userId: u._id, email: idDoc.collegeEmail, status: 'success' });
        } else {
          results.skipped += 1;
          results.details.push({ userId: u._id, status: 'skipped', reason: 'Role not applicable' });
        }
      } catch (err) {
        results.failed += 1;
        results.details.push({ userId: u._id, status: 'failed', error: err.message });
      }
    }

    return results;
  }
}

module.exports = IdentityProvisioningService;

