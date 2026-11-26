import api from '../utils/api';

/**
 * Service for public status, incidents, and enterprise SLA metrics
 */
export const statusService = {
  /**
   * Fetch public system status, component health, and 90-day uptime
   */
  getPublicStatus: async () => {
    const res = await api.get('/status/public');
    return res.data?.data;
  },

  /**
   * Fetch incident history
   */
  getIncidents: async (params = {}) => {
    const res = await api.get('/status/incidents', { params });
    return res.data?.data || [];
  },

  /**
   * Fetch Enterprise SLA metrics for the authenticated tenant
   */
  getTenantSLAMetrics: async (tenantId) => {
    const url = tenantId ? `/status/sla/${tenantId}` : '/status/sla-metrics';
    const res = await api.get(url);
    return res.data?.data;
  },
};

export default statusService;
