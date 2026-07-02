/**
 * PWA module — Progressive Web App lifecycle management.
 *
 * Handles:
 *   - Service worker registration
 *   - Install prompt interception
 *   - Update detection
 *   - Online/offline events
 */

var pwaDeferredPrompt = null;

/**
 * Register the service worker and set up event handlers.
 */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js')
      .then(function (reg) {
        console.log('[PWA] Service worker registered');
        reg.addEventListener('updatefound', function () {
          var installing = reg.installing;
          installing.addEventListener('statechange', function () {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              showUpdateAvailable();
            }
          });
        });
      })
      .catch(function (err) {
        console.warn('[PWA] Service worker registration failed:', err);
      });
  }
}

/**
 * Listen for the beforeinstallprompt event.
 * We capture the event and show our own install button.
 */
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  pwaDeferredPrompt = e;
  showInstallPrompt();
});

/**
 * Show a custom install button when the PWA is installable.
 */
function showInstallPrompt() {
  var existing = document.getElementById('pwaInstallBtn');
  if (existing) return;

  var btn = document.createElement('button');
  btn.id = 'pwaInstallBtn';
  btn.className = 'primary';
  btn.textContent = 'Install App';
  btn.style.cssText = 'position:fixed;bottom:calc(88px + env(safe-area-inset-bottom));right:16px;z-index:80;padding:10px 18px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.2);';

  btn.addEventListener('click', function () {
    if (!pwaDeferredPrompt) return;
    pwaDeferredPrompt.prompt();
    pwaDeferredPrompt.userChoice.then(function (choice) {
      if (choice.outcome === 'accepted') {
        console.log('[PWA] User accepted install prompt');
      }
      pwaDeferredPrompt = null;
      btn.remove();
    });
  });

  document.body.appendChild(btn);
}

/**
 * Notify the user that a new version is available.
 */
function showUpdateAvailable() {
  var toast = document.createElement('div');
  toast.className = 'toast';
  toast.style.cursor = 'pointer';
  toast.innerHTML = 'Update available. <strong>Refresh</strong>';
  toast.addEventListener('click', function () { window.location.reload(); });
  document.body.appendChild(toast);
}

/**
 * Track online/offline status and notify the app.
 */
function setupConnectivityListeners(onStatusChange) {
  window.addEventListener('online', function () {
    document.getElementById('offlineBanner').classList.remove('active');
    if (typeof onStatusChange === 'function') onStatusChange(true);
  });

  window.addEventListener('offline', function () {
    document.getElementById('offlineBanner').classList.add('active');
    if (typeof onStatusChange === 'function') onStatusChange(false);
  });

  // Set initial state
  if (!navigator.onLine) {
    document.getElementById('offlineBanner').classList.add('active');
  }
}
