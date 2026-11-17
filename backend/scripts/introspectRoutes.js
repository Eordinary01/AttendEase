process.env.NODE_ENV = 'test';
process.env.REDIS_URL = 'redis://127.0.0.1:6379';

// Mock external Redis & Bull for offline router introspection
const EventEmitter = require('events');
class MockRedis extends EventEmitter {
  constructor() {
    super();
    this.status = 'ready';
    this.options = { redisOptions: {} };
  }
  info() { return Promise.resolve('redis_version:6.0.0'); }
  duplicate() { return new MockRedis(); }
  get() { return Promise.resolve(null); }
  set() { return Promise.resolve('OK'); }
  del() { return Promise.resolve(1); }
  quit() { return Promise.resolve('OK'); }
  disconnect() {}
}

const redisClientModule = require('../utils/redisClient');
redisClientModule.getSharedRedisClient = () => new MockRedis();
redisClientModule.createDedicatedRedisClient = () => new MockRedis();
redisClientModule.createBullRedisClient = () => new MockRedis();

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const app = require('../index');

function parseHandlerDetails(fn) {
  const name = fn.name || '<anonymous>';
  const str = fn.toString();
  let auth = null;
  let role = null;
  let permission = null;
  let feature = null;
  let validator = null;

  if (name === 'authenticateToken' || str.includes('authenticateToken') || str.includes('jwt.verify')) {
    auth = 'authenticateToken';
  } else if (name === 'superAdminSupportBypass' || str.includes('superAdminSupportBypass')) {
    auth = 'authenticateToken+supportBypass';
  } else if (name === 'optionalAuth') {
    auth = 'optionalAuth';
  }

  if (name === 'adminOnly' || name === 'adminAuth' || str.includes("role !== 'admin'")) {
    role = 'admin';
  } else if (name === 'superAdminOnly' || name === 'superAdminAuth' || str.includes("role !== 'super_admin'")) {
    role = 'super_admin';
  } else if (name === 'teacherOnly' || str.includes("role !== 'teacher'")) {
    role = 'teacher';
  } else if (name === 'studentOnly' || str.includes("role !== 'student'")) {
    role = 'student';
  } else if (name === 'roleGuard' || name === 'authorizeRoles') {
    const m = str.match(/roles\s*=\s*\[([^\]]+)\]/) || str.match(/\[([a-zA-Z0-9_,'"\s]+)\]/);
    role = m ? m[1].replace(/['"\s]/g, '') : 'customRoleGuard';
  }

  if (name === 'requirePermission' || str.includes('hasPermission') || str.includes('req.permissions')) {
    const m = str.match(/requirePermission\(['"]([^'"]+)['"]\)/) || str.match(/permission\s*===?\s*['"]([^'"]+)['"]/);
    permission = m ? m[1] : name;
  }

  if (name === 'featureGuard' || str.includes('featureGuard') || str.includes('isFeatureEnabled')) {
    const m = str.match(/featureGuard\(['"]([^'"]+)['"]\)/) || str.match(/feature\s*===?\s*['"]([^'"]+)['"]/);
    feature = m ? m[1] : name;
  }

  if (name.toLowerCase().includes('validate') || name.toLowerCase().includes('schema') || str.includes('validationResult')) {
    validator = name;
  }

  return { name, str, auth, role, permission, feature, validator };
}

function analyzeStack(stack, prefix = '', inheritedContext = {}) {
  const routes = [];
  const currentContext = {
    auth: inheritedContext.auth || null,
    roles: [...(inheritedContext.roles || [])],
    permissions: [...(inheritedContext.permissions || [])],
    features: [...(inheritedContext.features || [])],
    validators: [...(inheritedContext.validators || [])]
  };

  stack.forEach(layer => {
    if (!layer.route && layer.name !== 'router') {
      // Router-level middleware! (e.g. router.use(authenticateToken))
      if (layer.handle) {
        const parsed = parseHandlerDetails(layer.handle);
        if (parsed.auth) currentContext.auth = parsed.auth;
        if (parsed.role && !currentContext.roles.includes(parsed.role)) currentContext.roles.push(parsed.role);
        if (parsed.permission && !currentContext.permissions.includes(parsed.permission)) currentContext.permissions.push(parsed.permission);
        if (parsed.feature && !currentContext.features.includes(parsed.feature)) currentContext.features.push(parsed.feature);
        if (parsed.validator && !currentContext.validators.includes(parsed.validator)) currentContext.validators.push(parsed.validator);
      }
    } else if (layer.route) {
      const routePath = (prefix + (layer.route.path || '')).replace(/\/+/g, '/');
      const methods = Object.keys(layer.route.methods).map(m => m.toUpperCase());
      const handlers = layer.route.stack.map(h => parseHandlerDetails(h.handle));

      methods.forEach(method => {
        let authMiddleware = currentContext.auth || 'None';
        let roleGuards = [...currentContext.roles];
        let permissions = [...currentContext.permissions];
        let featureGuards = [...currentContext.features];
        let validators = [...currentContext.validators];
        let controller = '<anonymous>';

        handlers.forEach((h, idx) => {
          if (h.auth) authMiddleware = h.auth;
          if (h.role && !roleGuards.includes(h.role)) roleGuards.push(h.role);
          if (h.permission && !permissions.includes(h.permission)) permissions.push(h.permission);
          if (h.feature && !featureGuards.includes(h.feature)) featureGuards.push(h.feature);
          if (h.validator && !validators.includes(h.validator)) validators.push(h.validator);

          if (idx === handlers.length - 1) {
            controller = h.name;
          }
        });

        routes.push({
          method,
          path: routePath,
          authMiddleware,
          roleGuards: roleGuards.length > 0 ? roleGuards.join(', ') : 'None',
          requirePermission: permissions.length > 0 ? permissions.join(', ') : 'None',
          featureGuard: featureGuards.length > 0 ? featureGuards.join(', ') : 'None',
          validator: validators.length > 0 ? validators.join(', ') : 'None',
          controller
        });
      });
    } else if (layer.name === 'router' && layer.handle.stack) {
      let routerPath = '';
      if (layer.regexp) {
        let str = layer.regexp.toString();
        let m = str.match(/^\/\^\\?(\/.*?)\\\/\?\(\?=\\\/\|\$\)/);
        if (m) {
          routerPath = m[1].replace(/\\\//g, '/').replace(/\\\./g, '.');
        } else {
          let m2 = str.match(/^\/\^\\?(\/.*?)\\\/\?/);
          if (m2) routerPath = m2[1].replace(/\\\//g, '/').replace(/\\\./g, '.');
        }
      }
      routes.push(...analyzeStack(layer.handle.stack, prefix + routerPath, currentContext));
    }
  });
  return routes;
}

// Deduplicate routes by method + path
const rawRoutes = analyzeStack(app._router.stack);
const routeMap = new Map();
rawRoutes.forEach(r => {
  const key = `${r.method} ${r.path}`;
  if (!routeMap.has(key)) {
    routeMap.set(key, r);
  }
});
const routes = Array.from(routeMap.values()).sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));

console.log(`\n=== ROUTE INVENTORY TOTAL: ${routes.length} unique endpoints ===`);

// Load OpenAPI spec
let openapiPaths = [];
try {
  const openapiContent = fs.readFileSync(path.join(__dirname, '../docs/openapi.yaml'), 'utf8');
  const openapiObj = yaml.load(openapiContent);
  if (openapiObj && openapiObj.paths) {
    Object.keys(openapiObj.paths).forEach(p => {
      Object.keys(openapiObj.paths[p]).forEach(m => {
        if (['get', 'post', 'put', 'delete', 'patch'].includes(m.toLowerCase())) {
          openapiPaths.push({
            method: m.toUpperCase(),
            path: p
          });
        }
      });
    });
  }
  console.log(`Loaded ${openapiPaths.length} endpoints from backend/docs/openapi.yaml`);
} catch (err) {
  console.error('Error reading openapi.yaml:', err.message);
}

// Diff inventory against openapi
function normalizePath(p) {
  // ensure leading /api/ prefix for uniform matching
  let clean = p.replace(/:([a-zA-Z0-9_]+)/g, '{$1}').replace(/\/+$/, '');
  if (!clean.startsWith('/api') && clean !== '/' && clean !== '/health') {
    clean = '/api' + clean;
  }
  return clean;
}

const expressNormMap = new Map();
routes.forEach(r => {
  expressNormMap.set(`${r.method} ${normalizePath(r.path)}`, r);
});

const openapiNormMap = new Map();
openapiPaths.forEach(o => {
  openapiNormMap.set(`${o.method} ${normalizePath(o.path)}`, o);
});

const undocumented = [];
routes.forEach(r => {
  const normKey = `${r.method} ${normalizePath(r.path)}`;
  if (!openapiNormMap.has(normKey)) {
    undocumented.push(r);
  }
});

const missingInCode = [];
openapiPaths.forEach(o => {
  const normKey = `${o.method} ${normalizePath(o.path)}`;
  if (!expressNormMap.has(normKey)) {
    missingInCode.push(o);
  }
});

const unauthenticated = routes.filter(r => r.authMiddleware === 'None' && !r.path.startsWith('/health') && r.path !== '/' && !r.path.startsWith('/api/landing') && !r.path.startsWith('/api/auth/login') && !r.path.startsWith('/api/auth/register') && !r.path.startsWith('/api/auth/forgot-password') && !r.path.startsWith('/api/auth/reset-password') && !r.path.startsWith('/api/maintenance/status') && !r.path.startsWith('/api/status'));

console.log(`\n--- OpenAPI Diff Summary ---`);
console.log(`Undocumented in openapi.yaml (exists in code, missing in spec): ${undocumented.length}`);
console.log(`Missing in code (specified in openapi.yaml, missing in router): ${missingInCode.length}`);
console.log(`Potentially Unauthenticated (non-public endpoints without auth middleware): ${unauthenticated.length}`);

// Output summary json for reporting
fs.writeFileSync(path.join(__dirname, 'route_inventory.json'), JSON.stringify({
  totalRoutes: routes.length,
  totalOpenApi: openapiPaths.length,
  undocumentedCount: undocumented.length,
  missingInCodeCount: missingInCode.length,
  unauthenticatedCount: unauthenticated.length,
  routes,
  undocumented,
  missingInCode,
  unauthenticated
}, null, 2));

console.log('Saved route inventory to backend/scripts/route_inventory.json');
process.exit(0);
