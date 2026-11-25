/**
 * Abstract IdentityProvider Interface
 *
 * All identity providers (Simulated, Google Workspace, Microsoft 365) must implement
 * this consistent interface.
 */

class BaseIdentityProvider {
  constructor(config = {}) {
    this.config = config;
    this.tenantId = config.tenantId ? String(config.tenantId) : null;
    this.domain = config.domain || 'institution.edu';
  }

  /**
   * Provision a new account in the directory.
   * @param {object} userData
   * @returns {Promise<{ externalId: string, email: string, status: string, isSimulated: boolean }>}
   */
  async createUser(userData) {
    throw new Error('createUser() must be implemented by provider');
  }

  /**
   * Fetch an existing user account by external ID or institutional email.
   * @param {string} identifier
   * @returns {Promise<object|null>}
   */
  async getUser(identifier) {
    throw new Error('getUser() must be implemented by provider');
  }

  /**
   * Update directory profile attributes.
   * @param {string} externalId
   * @param {object} updates
   * @returns {Promise<object>}
   */
  async updateUser(externalId, updates) {
    throw new Error('updateUser() must be implemented by provider');
  }

  /**
   * Suspend/Disable external account access.
   * @param {string} externalId
   * @returns {Promise<{ success: boolean, status: string }>}
   */
  async suspendUser(externalId) {
    throw new Error('suspendUser() must be implemented by provider');
  }

  /**
   * Reactivate a suspended account.
   * @param {string} externalId
   * @returns {Promise<{ success: boolean, status: string }>}
   */
  async reactivateUser(externalId) {
    throw new Error('reactivateUser() must be implemented by provider');
  }

  /**
   * Delete user account from external directory (only when authorised by policy).
   * @param {string} externalId
   * @returns {Promise<{ success: boolean }>}
   */
  async deleteUser(externalId) {
    throw new Error('deleteUser() must be implemented by provider');
  }

  /**
   * Check whether an email username is currently free in the provider directory.
   * @param {string} email
   * @returns {Promise<boolean>}
   */
  async checkUsernameAvailability(email) {
    throw new Error('checkUsernameAvailability() must be implemented by provider');
  }

  /**
   * List directory users with search/pagination.
   * @param {object} options
   * @returns {Promise<{ users: Array, total: number }>}
   */
  async listUsers(options = {}) {
    throw new Error('listUsers() must be implemented by provider');
  }

  /**
   * Run synchronization check between directory and AttendEase records.
   * @returns {Promise<{ scanned: number, matched: number, discrepancies: Array }>}
   */
  async syncUsers() {
    throw new Error('syncUsers() must be implemented by provider');
  }

  /**
   * Return metadata describing provider capabilities.
   * @returns {object}
   */
  getProviderCapabilities() {
    return {
      supportsMailboxProvisioning: false,
      supportsPasswordSync: false,
      supportsGroupMembership: false,
      supportsLicensing: false,
      isSimulated: false,
    };
  }
}

module.exports = BaseIdentityProvider;

