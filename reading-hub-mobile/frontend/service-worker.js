/**
 * Reading Hub — Service Worker
 *
 * Cache-first strategy for app shell, network-first for API calls.
 *
 * Caches:
 *   - App shell (HTML, CSS, JS)
 *   - App icons
 *   - Google Fonts
 *
 * Does NOT cache:
 *   - API responses (these are cached separately via localStorage)
 *   - External iframe pages (browser tab content)
 *
 * Lifecycle:
 *   - Install: Pre-cache app shell assets
 *   - Activate: Clean old caches
 *   - Fetch: Serve from cache with network fallback for app assets;
 *            pass through for all other requests
 */

var CACHE_NAME = 'reading-hub-v1';
var APP_SHELL = [
  'index.html',
  'css/styles.css',
  'js/api.js',
  'js/storage.js',
  'js/pwa.js',
  'js/metadata.js',
  'js/history.js',
  'js/browser.js',
  'js/app.js',
  'manifest.json',
  'icons/icon.svg'
];

// ── Install ──────────────────────────────────────────────────────────────

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

// ── Activate ─────────────────────────────────────────────────────────────

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (cacheNames) {
      return Promise.all(
        cacheNames
          .filter(function (name) { return name !== CACHE_NAME; })
          .map(function (name) { return caches.delete(name); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

// ── Fetch ────────────────────────────────────────────────────────────────

self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);

  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip API calls — let them go to the network
  if (url.href.indexOf('script.google.com') > -1 ||
      url.href.indexOf('googleapis.com') > -1) {
    return;
  }

  // Skip iframe content — don't cache external pages
  if (event.request.mode === 'navigate' &&
      url.href.indexOf(self.location.origin) === -1) {
    return;
  }

  // Cache-first for app assets, network-first for everything else
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) return cached;

      return fetch(event.request).then(function (response) {
        // Cache successful responses for app assets
        if (response.ok && response.status === 200) {
          var clone = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            // Only cache same-origin resources or known CDNs
            if (url.origin === self.location.origin ||
                url.href.indexOf('fonts.googleapis.com') > -1 ||
                url.href.indexOf('fonts.gstatic.com') > -1) {
              cache.put(event.request, clone);
            }
          });
        }
        return response;
      }).catch(function () {
        // Network failed — try to serve the cached index.html for navigation
        if (event.request.mode === 'navigate') {
          return caches.match('index.html');
        }
        // Otherwise, fail
        return new Response('Offline', { status: 503 });
      });
    })
  );
});
