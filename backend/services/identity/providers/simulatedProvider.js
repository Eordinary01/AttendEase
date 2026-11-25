/**
 * Simulated Identity Provider for Development & Testing Mode
 *
 * Implements the full BaseIdentityProvider interface without external API calls or real credentials.
 * Simulates realistic operational scenarios:
 * - Deterministic bulk provisioning
 * - Configurable failure injection (duplicate, timeout, permission, rate limit)
 * - Lifecycle state transitions (create, suspend, reactivate, sync, delete)
 * - Safe visual and programmatic tagging: isSimulated = true
 */

const BaseIdentityProvider = require('./baseProvider');
const logger = require('../../../utils/logger');

// Multi-tenant in-memory simulation directory store: Map<tenantId, Map<email, userRecord>>
const simulatedDirectoryByTenant = new Map();

function getTenantStore(tenantId) {
  const tid = String(tenantId || 'global_dev');
  if (!simulatedDirectoryByTenant.has(tid)) {
    simulatedDirectoryByTenant.set(tid, new Map());
  }
  return simulatedDirectoryByTenant.get(tid);
}

class SimulatedIdentityProvider extends BaseIdentityProvider {
  constructor(config = {}) {
    super(config);
    this.simulationSettings = {
      simulateFailureRate: Number(config.simulationSettings?.simulateFailureRate) || 0,
      failureType: config.simulationSettings?.failureType || 'none',
      latencyMs: Number(config.simulationSettings?.latencyMs) || 50,
    };
  }

  /**
   * Applies artificial latency and injects configured failure modes if enabled
   */
  async _simulateOperationalConditions(actionName) {
    const { latencyMs, simulateFailureRate, failureType } = this.simulationSettings;

    if (latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, latencyMs));
    }

    if (simulateFailureRate > 0) {
      const roll = Math.random() * 100;
      if (roll < simulateFailureRate) {
        switch (failureType) {
          case 'duplicate': {
            const err = new Error(`[SIMULATED] Provider rejected account: Conflict / Duplicate email.`);
            err.code = 'SIM_DUPLICATE_EMAIL';
            err.status = 409;
            throw err;
          }
          case 'timeout': {
            const err = new Error(`[SIMULATED] Directory API gateway timeout after 5000ms.`);
            err.code = 'SIM_API_TIMEOUT';
            err.status = 504;
            throw err;
          }
          case 'permission': {
            const err = new Error(`[SIMULATED] Insufficient directory management privileges.`);
            err.code = 'SIM_PERMISSION_DENIED';
            err.status = 403;
            throw err;
          }
          case 'rate_limit': {
            const err = new Error(`[SIMULATED] Directory quota exceeded (429 Too Many Requests).`);
            err.code = 'SIM_RATE_LIMITED';
            err.status = 429;
            throw err;
          }
          default: {
            const err = new Error(`[SIMULATED] Provider API error during ${actionName}.`);
            err.code = 'SIM_GENERIC_FAILURE';
            throw err;
          }
        }
      }
    }
  }

  /**
   * Provision account in simulated directory
   */
  async createUser(userData) {
    await this._simulateOperationalConditions('createUser');

    const {
      firstName,
      lastName,
      email,
      personalEmail,
      role = 'student',
      department = '',
      rollNo = '',
    } = userData;

    if (!email || !email.includes('@')) {
      const err = new Error(`Invalid email address format: "${email}"`);
      err.code = 'INVALID_EMAIL_SYNTAX';
      throw err;
    }

    const store = getTenantStore(this.tenantId);
    const normalizedEmail = email.toLowerCase().trim();

    if (store.has(normalizedEmail)) {
      const err = new Error(`[SIMULATED] Account with email "${normalizedEmail}" already exists in directory.`);
      err.code = 'EMAIL_ALREADY_EXISTS';
      err.status = 409;
      throw err;
    }

    const externalId = `sim_usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const record = {
      externalId,
      email: normalizedEmail,
      personalEmail: personalEmail ? personalEmail.toLowerCase().trim() : '',
      firstName: firstName || '',
      lastName: lastName || '',
      displayName: `${firstName || ''} ${lastName || ''}`.trim() || normalizedEmail.split('@')[0],
      role,
      department,
      rollNo,
      status: 'active',
      mailboxStatus: 'ready',
      isSimulated: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    store.set(normalizedEmail, record);

    logger.info(`[SIMULATED PROVIDER] Created account: ${normalizedEmail} (ExternalId: ${externalId})`, {
      tenantId: this.tenantId,
      role,
    });

    return {
      externalId,
      email: normalizedEmail,
      status: 'active',
      isSimulated: true,
      provider: 'simulated',
    };
  }

  /**
   * Fetch account
   */
  async getUser(identifier) {
    await this._simulateOperationalConditions('getUser');
    const store = getTenantStore(this.tenantId);

    const lookup = String(identifier).toLowerCase().trim();
    if (store.has(lookup)) {
      return store.get(lookup);
    }

    for (const record of store.values()) {
      if (record.externalId === identifier) {
        return record;
      }
    }

    return null;
  }

  /**
   * Update account
   */
  async updateUser(externalId, updates) {
    await this._simulateOperationalConditions('updateUser');
    const user = await this.getUser(externalId);
    if (!user) {
      const err = new Error(`[SIMULATED] User with ID "${externalId}" not found.`);
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    Object.assign(user, updates, { updatedAt: new Date() });
    return user;
  }

  /**
   * Suspend account
   */
  async suspendUser(externalId) {
    await this._simulateOperationalConditions('suspendUser');
    const user = await this.getUser(externalId);
    if (!user) {
      const err = new Error(`[SIMULATED] User with ID "${externalId}" not found for suspension.`);
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    user.status = 'suspended';
    user.updatedAt = new Date();
    logger.info(`[SIMULATED PROVIDER] Suspended account: ${user.email}`, { externalId, tenantId: this.tenantId });
    return { success: true, status: 'suspended', isSimulated: true };
  }

  /**
   * Reactivate account
   */
  async reactivateUser(externalId) {
    await this._simulateOperationalConditions('reactivateUser');
    const user = await this.getUser(externalId);
    if (!user) {
      const err = new Error(`[SIMULATED] User with ID "${externalId}" not found for reactivation.`);
      err.code = 'USER_NOT_FOUND';
      throw err;
    }

    user.status = 'active';
    user.updatedAt = new Date();
    logger.info(`[SIMULATED PROVIDER] Reactivated account: ${user.email}`, { externalId, tenantId: this.tenantId });
    return { success: true, status: 'active', isSimulated: true };
  }

  /**
   * Delete account
   */
  async deleteUser(externalId) {
    await this._simulateOperationalConditions('deleteUser');
    const user = await this.getUser(externalId);
    if (!user) {
      return { success: false, notFound: true };
    }

    const store = getTenantStore(this.tenantId);
    store.delete(user.email);
    logger.info(`[SIMULATED PROVIDER] Deleted account: ${user.email}`, { externalId, tenantId: this.tenantId });
    return { success: true, isSimulated: true };
  }

  /**
   * Check if username is available in directory
   */
  async checkUsernameAvailability(email) {
    if (!email) return false;
    const store = getTenantStore(this.tenantId);
    const normalized = email.toLowerCase().trim();
    return !store.has(normalized);
  }

  /**
   * List users in simulated directory
   */
  async listUsers(options = {}) {
    await this._simulateOperationalConditions('listUsers');
    const store = getTenantStore(this.tenantId);
    const users = Array.from(store.values());

    const { query = '', limit = 50, page = 1 } = options;
    let filtered = users;

    if (query) {
      const q = query.toLowerCase();
      filtered = users.filter(
        (u) => u.email.includes(q) || u.displayName.toLowerCase().includes(q) || (u.rollNo && u.rollNo.includes(q))
      );
    }

    const total = filtered.length;
    const start = (page - 1) * limit;
    const paginated = filtered.slice(start, start + limit);

    return {
      users: paginated,
      total,
      page,
      limit,
      isSimulated: true,
    };
  }

  /**
   * Synchronize directory
   */
  async syncUsers() {
    await this._simulateOperationalConditions('syncUsers');
    const store = getTenantStore(this.tenantId);
    return {
      scanned: store.size,
      matched: store.size,
      discrepancies: [],
      isSimulated: true,
      syncedAt: new Date(),
    };
  }

  getProviderCapabilities() {
    return {
      supportsMailboxProvisioning: true,
      supportsPasswordSync: true,
      supportsGroupMembership: true,
      supportsLicensing: false,
      isSimulated: true,
      providerName: 'Simulated Local Directory (Development Mode)',
    };
  }

  /**
   * Reset store (useful for tests)
   */
  static resetStore(tenantId = null) {
    if (tenantId) {
      simulatedDirectoryByTenant.delete(String(tenantId));
    } else {
      simulatedDirectoryByTenant.clear();
    }
  }
}

module.exports = SimulatedIdentityProvider;

