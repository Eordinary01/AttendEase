const SimulatedIdentityProvider = require('./simulatedProvider');
const GoogleWorkspaceProvider = require('./googleWorkspaceProvider');
const Microsoft365Provider = require('./microsoft365Provider');
const { decryptCredentials } = require('../../../utils/cryptoVault');

/**
 * Resolves the appropriate IdentityProvider instance for a tenant based on configuration.
 * Enforces development (simulated) vs production mode separation at the backend level.
 *
 * @param {object} tenant - Mongoose Tenant document or plain object
 * @returns {BaseIdentityProvider}
 */
function getIdentityProviderForTenant(tenant) {
  const identityConfig = tenant?.identityConfig || {};
  const {
    identityMode = 'simulated',
    provider = 'simulated',
    primaryDomain = 'institution.edu',
    providerCredentialsEncrypted = null,
    providerConfig = {},
    simulationSettings = {},
  } = identityConfig;

  const baseConfig = {
    tenantId: tenant._id ? String(tenant._id) : (tenant.id || 'dev'),
    domain: primaryDomain || `${tenant.subdomain || 'demo'}.attendease.edu`,
    tenantDirectoryId: providerConfig?.tenantDirectoryId,
    serviceAccountEmail: providerConfig?.serviceAccountEmail,
  };

  // 1. Production Mode
  if (identityMode === 'production') {
    let credentials = null;
    if (providerCredentialsEncrypted) {
      try {
        credentials = decryptCredentials(providerCredentialsEncrypted);
      } catch (err) {
        credentials = null;
      }
    }

    if (provider === 'google_workspace') {
      return new GoogleWorkspaceProvider({ ...baseConfig, credentials });
    }

    if (provider === 'microsoft_365') {
      return new Microsoft365Provider({ ...baseConfig, credentials });
    }
  }

  // 2. Default & Development Mode: Simulated Provider
  return new SimulatedIdentityProvider({
    ...baseConfig,
    simulationSettings,
  });
}

module.exports = {
  getIdentityProviderForTenant,
  SimulatedIdentityProvider,
  GoogleWorkspaceProvider,
  Microsoft365Provider,
};

