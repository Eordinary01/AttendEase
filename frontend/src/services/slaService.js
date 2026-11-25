import api from '../utils/api';

/**
 * Enterprise SLA Metrics, Technical Lead & Contractual Credit Service
 */
export const slaService = {
  /**
   * Fetch contractual SLA metrics, uptime, response times, and credits
   */
  getTenantSLAMetrics: async (tenantId) => {
    try {
      const url = tenantId ? `/status/sla/${tenantId}` : '/status/sla-metrics';
      const res = await api.get(url);
      return res.data?.data;
    } catch (err) {
      // Fallback to /sla/my-sla if needed
      const fallbackUrl = tenantId ? `/sla/status/${tenantId}` : '/sla/my-sla';
      const fallbackRes = await api.get(fallbackUrl);
      return fallbackRes.data?.data;
    }
  },

  /**
   * Fetch SLA incidents for a tenant
   */
  getIncidents: async (tenantId) => {
    const res = await api.get(`/sla/incidents/${tenantId}`);
    return res.data?.data || [];
  },

  /**
   * Log SLA incident (SuperAdmin only)
   */
  logIncident: async (incidentData) => {
    const res = await api.post('/sla/incidents', incidentData);
    return res.data?.data;
  },

  /**
   * Update/resolve incident (SuperAdmin only)
   */
  updateIncident: async (id, updateData) => {
    const res = await api.patch(`/sla/incidents/${id}`, updateData);
    return res.data?.data;
  },

  // ==========================================
  // Campus Self-Service Technical Lead
  // ==========================================

  /**
   * Get campus Lead Solutions Architect configuration & staff candidates
   */
  getTechnicalLead: async () => {
    const res = await api.get('/tenant/technical-lead');
    return res.data?.data;
  },

  /**
   * Update campus Lead Solutions Architect configuration
   */
  updateTechnicalLead: async (data) => {
    const res = await api.put('/tenant/technical-lead', data);
    return res.data?.data;
  },

  // ==========================================
  // SLA Credit Ledger & Claims
  // ==========================================

  /**
   * Get tenant SLA credit balance and claims history
   */
  getMyCredits: async () => {
    const res = await api.get('/sla/my-credits');
    return res.data?.data;
  },

  /**
   * Tenant Admin: Submit an SLA service credit claim
   */
  submitClaim: async (claimData) => {
    const res = await api.post('/sla/claim', claimData);
    return res.data?.data;
  },

  /**
   * SuperAdmin: Get all SLA credit ledger entries across all tenants
   */
  getLedger: async (params = {}) => {
    const res = await api.get('/sla/ledger', { params });
    return res.data?.data;
  },

  /**
   * SuperAdmin: Direct credit adjustment / goodwill credit issue
   */
  adjustCredit: async (adjustmentData) => {
    const res = await api.post('/sla/ledger/adjust', adjustmentData);
    return res.data?.data;
  },

  /**
   * SuperAdmin: Approve, reject, or mark applied for an SLA credit claim
   */
  updateClaimStatus: async (id, status, reviewNotes) => {
    const res = await api.patch(`/sla/ledger/${id}/status`, { status, reviewNotes });
    return res.data?.data;
  },

  /**
   * SuperAdmin: Simulate an outage to test automatic SLA breach calculation
   */
  simulateOutage: async (simulationData) => {
    const res = await api.post('/sla/simulate-outage', simulationData);
    return res.data?.data;
  },

  /**
   * SuperAdmin: Trigger manual monthly SLA credit application sweep
   */
  applyMonthlyCredits: async (data = {}) => {
    const res = await api.post('/sla/apply-monthly-credits', data);
    return res.data?.data;
  },
};

export default slaService;
