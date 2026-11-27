/**
 * ATTENDEASE PROGRESSIVE WEB APP (PWA) SERVICE WORKER
 * Safe offline app shell, zero-leakage API boundary, and face model weight caching.
 *
 * CRITICAL SECURITY & TENANT ISOLATION RULES:
 * 1. NEVER cache authenticated API responses (/api/*). Zero cross-tenant / cross-user data leakage.
 * 2. NEVER intercept SSE / EventSource streams (/api/events, /super/logs/feed).
 * 3. Cache-first for static face-api.js model weights (/models/*).
 * 4. Stale cache cleanup on activation.
 * 5. Purge user data caches on logout signal.
 */

const CACHE_VERSION = 'v1.0.0';
const STATIC_CACHE = `attendease-shell-${CACHE_VERSION}`;
const MODEL_CACHE = `attendease-models-${CACHE_VERSION}`;

// Precache essential application shell assets
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/favicon.ico',
  '/logo192.png',
  '/logo512.png',
];

// 1. Install Event: Precache static shell and activate immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        // Warning only if non-essential asset fails to precache
        console.warn('[SW] Some precache assets failed:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// 2. Activate Event: Clean up old stale caches
self.addEventListener('activate', (event) => {
  const allowedCaches = [STATIC_CACHE, MODEL_CACHE];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (!allowedCaches.includes(name)) {
            console.info('[SW] Purging stale cache:', name);
            return caches.delete(name);
          }
          return null;
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 3. Message Event: IPC commands from main thread (Updates & Logout)
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  // Security: On user logout, wipe any transient caches containing user information
  if (event.data.type === 'PURGE_USER_DATA') {
    event.waitUntil(
      caches.keys().then((names) => {
        return Promise.all(
          names.filter((name) => !name.startsWith('attendease-models-')).map((name) => {
            console.info('[SW] Purging user data cache on logout:', name);
            return caches.delete(name);
          })
        );
      })
    );
  }
});

// 4. Fetch Event: Safe Routing Strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // RULE A: Non-GET requests (POST, PUT, DELETE, PATCH) bypass SW completely
  if (request.method !== 'GET') {
    return;
  }

  // RULE B: SSE / EventSource / Real-time streams NEVER intercepted
  const isSSE = url.pathname.includes('/events') ||
                url.pathname.includes('/feed') ||
                request.headers.get('accept')?.includes('text/event-stream');
  if (isSSE) {
    return; // Pass directly to native network
  }

  // RULE C: Backend API Routes (/api/*) — Network-Only (ZERO Caching of Authenticated Data)
  // Guarantees zero cross-tenant data leakage and zero stale permission reads
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(async () => {
        // Retry once after a brief delay if the browser is online (handles cold starts / transient drops)
        if (self.navigator && self.navigator.onLine !== false) {
          await new Promise((r) => setTimeout(r, 600));
          try {
            return await fetch(request);
          } catch (_) {
            return new Response(
              JSON.stringify({
                success: false,
                timeout: true,
                message: 'Server is taking longer than expected to respond. Please try again.',
              }),
              {
                status: 504,
                statusText: 'Gateway Timeout',
                headers: { 'Content-Type': 'application/json' },
              }
            );
          }
        }
        // Return structured offline JSON response only when truly offline
        return new Response(
          JSON.stringify({
            success: false,
            offline: true,
            message: 'You are currently offline. Requests requiring live server connectivity cannot be completed.',
          }),
          {
            status: 503,
            statusText: 'Service Unavailable (Offline)',
            headers: { 'Content-Type': 'application/json' },
          }
        );
      })
    );
    return;
  }

  // RULE D: Face Recognition Neural Network Models (/models/* or face-api weights)
  // Cache-First strategy with long-lived persistence
  const isFaceModel = url.pathname.includes('/models/') ||
                      url.pathname.endsWith('shard1') ||
                      url.pathname.endsWith('model.json') ||
                      url.pathname.endsWith('.bin');
  if (isFaceModel) {
    event.respondWith(
      caches.open(MODEL_CACHE).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          return fetch(request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // RULE E: HTML Navigation Requests (App Shell fallback)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => {
        return caches.match('/index.html').then((cachedIndex) => {
          return cachedIndex || caches.match('/');
        });
      })
    );
    return;
  }

  // RULE F: Static Assets (JS, CSS, images, webfonts) — Stale-While-Revalidate
  const isStaticAsset = url.origin === self.location.origin && (
    url.pathname.startsWith('/static/') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2')
  );

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(STATIC_CACHE).then((cache) => {
              cache.put(request, networkResponse.clone());
            });
          }
          return networkResponse;
        }).catch(() => null);

        return cachedResponse || fetchPromise;
      })
    );
  }
});
