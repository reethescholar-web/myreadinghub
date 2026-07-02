/**
 * Browser module — in-app reading browser.
 *
 * Provides an iframe-based browser with navigation controls, reading detection,
 * and bookmarking. This is the "📖 Browser" tab.
 *
 * Architecture notes:
 *   - Uses an <iframe> for page embedding. Cross-origin restrictions mean we
 *     cannot read the content of most pages. All reading detection and metadata
 *     extraction is therefore URL-based, not content-based.
 *   - X-Frame-Options and CSP headers may prevent some sites from loading in
 *     the iframe. This is a browser security feature we respect. When a site
 *     refuses to load, we fall back gracefully (open in external browser).
 *   - The address bar shows the current URL. Users can type/paste any URL.
 *   - Navigation history is maintained locally via the storage module.
 *   - Quick links provide one-tap access to supported reading websites.
 */

var Browser = (function () {
  'use strict';

  // ── State ──────────────────────────────────────────────────────────────

  var state = {
    currentUrl: '',
    canGoBack: false,
    canGoForward: false,
    isLoading: false,
    history: [],        // Navigation history stack
    historyIndex: -1,   // Current position in history stack
    bookmarks: []
  };

  // ── DOM References (set during init) ────────────────────────────────────

  var els = {};

  // ── Quick Links ─────────────────────────────────────────────────────────

  var QUICK_LINKS = [
    { label: 'MangaDex', url: 'https://mangadex.org' },
    { label: 'Bato',      url: 'https://bato.to' },
    { label: 'Vyvymanga', url: 'https://vyvymanga.net' },
    { label: 'MyReadingManga', url: 'https://myreadingmanga.info' },
    { label: 'Mangago',  url: 'https://mangago.me' },
    { label: 'NovelUpdates', url: 'https://novelupdates.com' },
    { label: 'Royal Road',    url: 'https://royalroad.com' },
    { label: 'AO3',      url: 'https://archiveofourown.org' }
  ];

  // ── Initialization ──────────────────────────────────────────────────────

  /**
   * Initialize the browser module. Called once during app startup.
   */
  function init() {
    cacheDom();
    bindEvents();
    loadBookmarks();
    restoreSession();
  }

  /**
   * Cache DOM element references to avoid repeated lookups.
   */
  function cacheDom() {
    els.addressBar   = document.getElementById('browserUrl');
    els.frame        = document.getElementById('browserFrame');
    els.container    = document.getElementById('browserContainer');
    els.backBtn      = document.getElementById('browserBack');
    els.forwardBtn   = document.getElementById('browserForward');
    els.refreshBtn   = document.getElementById('browserRefresh');
    els.homeBtn      = document.getElementById('browserHome');
    els.bookmarkBtn  = document.getElementById('browserBookmark');
    els.externalBtn  = document.getElementById('browserExternal');
    els.loadingBar   = document.getElementById('browserLoadingBar');
    els.loadingEl    = document.getElementById('browserLoading');
    els.placeholder  = document.getElementById('browserPlaceholder');
    els.historyList  = document.getElementById('browserHistoryList');
  }

  /**
   * Bind event listeners for browser controls.
   */
  function bindEvents() {
    // Address bar: navigate on Enter
    els.addressBar.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        navigate(els.addressBar.value.trim());
      }
    });

    // Navigation buttons
    els.backBtn.addEventListener('click', goBack);
    els.forwardBtn.addEventListener('click', goForward);
    els.refreshBtn.addEventListener('click', refresh);
    els.homeBtn.addEventListener('click', goHome);
    els.bookmarkBtn.addEventListener('click', toggleBookmark);
    els.externalBtn.addEventListener('click', openExternal);

    // Iframe load events
    els.frame.addEventListener('load', onFrameLoaded);
    els.frame.addEventListener('error', onFrameError);
  }

  // ── Navigation ──────────────────────────────────────────────────────────

  /**
   * Navigate to a URL. Normalizes the input first.
   * @param {string} url - The URL to navigate to
   */
  function navigate(url) {
    if (!url) return;

    // Auto-prepend https:// if no protocol is specified
    if (!/^https?:\/\//i.test(url)) {
      url = 'https://' + url;
    }

    // Validate URL format
    try {
      new URL(url);
    } catch (e) {
      toast('Invalid URL');
      return;
    }

    // If it's the same as current, just refresh
    if (url === state.currentUrl) {
      refresh();
      return;
    }

    // Push onto history stack
    if (state.historyIndex >= 0) {
      // Truncate forward history
      state.history = state.history.slice(0, state.historyIndex + 1);
    }
    state.history.push(url);
    state.historyIndex = state.history.length - 1;

    loadUrl(url);
  }

  /**
   * Actually load the URL in the iframe.
   * @param {string} url
   */
  function loadUrl(url) {
    state.currentUrl = url;
    els.addressBar.value = url;
    showLoading();

    // Before setting src, show the URL as a precaution against
    // X-Frame-Options blocking. If blocked, the iframe's onerror won't fire,
    // but the load event won't fire either. We handle this with a timeout.
    var loadTimeout = setTimeout(function () {
      // If still loading after 8 seconds, likely blocked by X-Frame-Options
      if (state.isLoading) {
        console.log('[Browser] Page load timed out — may be blocked by X-Frame-Options');
        // Don't show error yet; let the user decide
        hideLoading();
      }
    }, 8000);

    // Store the timeout ref so we can clear it on successful load
    state._loadTimeout = loadTimeout;
    els.frame.src = url;

    updateNavButtons();
    saveSession();

    // Record in browser history
    recordPageVisited(url, extractTitleFromUrl(url) || url);
  }

  /**
   * Handle successful iframe load.
   * When a page loads successfully inside the iframe, we may attempt to
   * detect if it's a supported reading site.
   */
  function onFrameLoaded() {
    clearTimeout(state._loadTimeout);
    hideLoading();

    var url = els.frame.src || state.currentUrl;
    state.currentUrl = url;
    els.addressBar.value = url;
    updateNavButtons();
    saveSession();

    // Update the page title if we can read it (same-origin only)
    try {
      var doc = els.frame.contentDocument;
      if (doc && doc.title) {
        var pageTitle = doc.title;
        recordPageVisited(url, pageTitle);

        // Attempt to update the history list item title
        updateHistoryItemTitle(url, pageTitle);
      }
    } catch (e) {
      // Cross-origin — expected, silently skip
    }

    // Detect reading site and show popup
    detectAndPrompt(url);

    // Update bookmark button state
    updateBookmarkButton();
  }

  /**
   * Handle iframe load error (e.g., DNS failure, connection refused).
   */
  function onFrameError() {
    clearTimeout(state._loadTimeout);
    hideLoading();
    toast('Failed to load page');
  }

  // ── Navigation Controls ──────────────────────────────────────────────────

  function goBack() {
    if (state.historyIndex <= 0) return;
    state.historyIndex--;
    var url = state.history[state.historyIndex];
    els.frame.src = url;
    state.currentUrl = url;
    els.addressBar.value = url;
    updateNavButtons();
  }

  function goForward() {
    if (state.historyIndex >= state.history.length - 1) return;
    state.historyIndex++;
    var url = state.history[state.historyIndex];
    els.frame.src = url;
    state.currentUrl = url;
    els.addressBar.value = url;
    updateNavButtons();
  }

  function refresh() {
    if (!state.currentUrl) return;
    showLoading();
    els.frame.src = state.currentUrl;
  }

  function goHome() {
    // Show the placeholder view (quick links)
    els.frame.src = 'about:blank';
    els.frame.style.display = 'none';
    els.placeholder.style.display = 'flex';
    state.currentUrl = '';
    els.addressBar.value = '';
    updateNavButtons();
  }

  // ── External Browser ────────────────────────────────────────────────────

  /**
   * Open the current URL in the device's default browser.
   * This is the fallback when X-Frame-Options or CSP prevents embedding.
   */
  function openExternal() {
    if (!state.currentUrl) return;
    window.open(state.currentUrl, '_blank');
    toast('Opened in external browser');
  }

  // ── Bookmarks ───────────────────────────────────────────────────────────

  function loadBookmarks() {
    state.bookmarks = lsGet('readingHubBookmarks', []);
  }

  function saveBookmarks() {
    lsSet('readingHubBookmarks', state.bookmarks);
  }

  function toggleBookmark() {
    if (!state.currentUrl) return;

    var existing = state.bookmarks.findIndex(function (b) {
      return b.url === state.currentUrl;
    });

    if (existing >= 0) {
      state.bookmarks.splice(existing, 1);
      saveBookmarks();
      toast('Bookmark removed');
    } else {
      state.bookmarks.push({
        url: state.currentUrl,
        title: els.frame.contentDocument ? els.frame.contentDocument.title : extractTitleFromUrl(state.currentUrl),
        addedAt: Date.now()
      });
      saveBookmarks();
      toast('Page bookmarked!');
    }
    updateBookmarkButton();
  }

  function updateBookmarkButton() {
    if (!state.currentUrl) {
      els.bookmarkBtn.textContent = '🔖';
      return;
    }
    var isBookmarked = state.bookmarks.some(function (b) { return b.url === state.currentUrl; });
    els.bookmarkBtn.textContent = isBookmarked ? '★' : '☆';
  }

  function updateHistoryItemTitle(url, title) {
    // This is handled by the storage module automatically
  }

  // ── Reading Detection ───────────────────────────────────────────────────

  /**
   * Detect if the current page is a supported reading site.
   * If so, and if we haven't prompted for this URL before, show the popup.
   *
   * @param {string} url - The current URL
   */
  function detectAndPrompt(url) {
    var site = detectReadingSite(url);
    if (!site) return;

    // Check if already dismissed
    if (isPopupDismissed(url)) return;

    // Check if already in library
    var alreadySaved = window.state && window.state.data && window.state.data.some(function (b) {
      return b.Link && b.Link.toLowerCase() === url.toLowerCase();
    });
    if (alreadySaved) return;

    showReadingPopup(url, site);
  }

  /**
   * Show the "I see you're reading" floating popup.
   * @param {string} url - The detected URL
   * @param {object} site - Site info from detectReadingSite()
   */
  function showReadingPopup(url, site) {
    // Remove any existing popup
    var existing = document.querySelector('.reading-popup');
    if (existing) existing.remove();

    var popup = document.createElement('div');
    popup.className = 'reading-popup';
    popup.innerHTML =
      '<p class="reading-popup-text">I see you\'re reading something pretty spicy <span style="font-size:20px">😏</span></p>' +
      '<p class="reading-popup-text" style="font-size:13px;opacity:.8;margin-top:-8px">Want to save this to your library?</p>' +
      '<div class="reading-popup-actions">' +
        '<button class="reading-popup-btn primary" id="popupSave">Sure why not</button>' +
        '<button class="reading-popup-btn ghost" id="popupLater">Maybe later</button>' +
      '</div>';

    document.body.appendChild(popup);

    document.getElementById('popupSave').addEventListener('click', function () {
      popup.remove();
      handleSaveFromBrowser(url);
    });

    document.getElementById('popupLater').addEventListener('click', function () {
      popup.remove();
      dismissPopup(url, false);  // Dismiss for this session only
    });
  }

  /**
   * Handle the "Sure why not" button click.
   * Switches to the Add tab and auto-fills metadata.
   * @param {string} url - The URL to save
   */
  async function handleSaveFromBrowser(url) {
    showLoader('Extracting metadata...');

    // Switch to Add tab
    if (typeof showTab === 'function') {
      showTab('add');
    }

    // Fill in the link
    byId('link').value = url;

    // Extract metadata asynchronously
    try {
      var metadata = await extractMetadataFromPage(url);

      // Fill form fields
      applyMetadataToForm(metadata);

      // If chapter detected, suggest progress
      if (metadata.chapter) {
        byId('current').value = metadata.chapter;
      }
    } catch (err) {
      console.warn('[Browser] Metadata extraction failed:', err);
      // Fallback: just fill the type from URL
      byId('type').value = guessTypeFromUrl(url);
    }

    hideLoader();
    toast('Metadata filled! Review and save.');
  }

  // ── UI Helpers ──────────────────────────────────────────────────────────

  function showLoading() {
    state.isLoading = true;
    els.loadingEl.style.display = 'block';
    els.loadingBar.style.width = '30%';

    // Simulate progress (can't track real iframe progress)
    setTimeout(function () {
      if (state.isLoading) els.loadingBar.style.width = '60%';
    }, 1000);
    setTimeout(function () {
      if (state.isLoading) els.loadingBar.style.width = '85%';
    }, 3000);
  }

  function hideLoading() {
    state.isLoading = false;
    els.loadingBar.style.width = '100%';
    setTimeout(function () {
      els.loadingEl.style.display = 'none';
      els.loadingBar.style.width = '0%';
    }, 300);
  }

  function updateNavButtons() {
    els.backBtn.disabled = state.historyIndex <= 0;
    els.forwardBtn.disabled = state.historyIndex >= state.history.length - 1;
  }

  // ── Session Persistence ─────────────────────────────────────────────────

  function saveSession() {
    saveBrowserSession({
      url: state.currentUrl,
      history: state.history,
      historyIndex: state.historyIndex,
      timestamp: Date.now()
    });
  }

  function restoreSession() {
    var session = getBrowserSession();
    if (session && session.url) {
      // Restore the last visited URL
      state.history = session.history || [];
      state.historyIndex = session.historyIndex || 0;

      if (state.history.length > 0 && state.historyIndex >= 0) {
        var lastUrl = state.history[state.historyIndex];
        state.currentUrl = lastUrl;
        els.addressBar.value = lastUrl;

        // Don't auto-load; just show the URL
        // User can press Enter to reload
      }
    }

    updateNavButtons();
    updateBookmarkButton();
    renderBrowserHistory();
  }

  // ── History Rendering ───────────────────────────────────────────────────

  function renderBrowserHistory() {
    if (!els.historyList) return;
    var items = getRecentPages(10);

    if (items.length === 0) {
      els.historyList.innerHTML = '<div class="empty" style="margin:0;padding:12px;font-size:13px">No pages visited yet</div>';
      return;
    }

    els.historyList.innerHTML = items.map(function (item) {
      var displayTitle = item.title || item.url;
      var displayUrl = item.url.length > 50 ? item.url.slice(0, 50) + '...' : item.url;
      return '<div class="browser-history-item" data-url="' + esc(item.url) + '">' +
        '<span class="page-icon">📄</span>' +
        '<div style="flex:1;min-width:0">' +
          '<div class="page-title">' + esc(displayTitle) + '</div>' +
          '<div class="page-url">' + esc(displayUrl) + '</div>' +
        '</div>' +
      '</div>';
    }).join('');

    // Click handlers for history items
    els.historyList.querySelectorAll('.browser-history-item').forEach(function (el) {
      el.addEventListener('click', function () {
        var url = el.dataset.url;
        if (url) {
          els.placeholder.style.display = 'none';
          els.frame.style.display = 'block';
          navigate(url);
        }
      });
    });
  }

  // ── Quick Links Rendering ───────────────────────────────────────────────

  function renderQuickLinks() {
    var container = document.getElementById('browserQuickLinks');
    if (!container) return;

    container.innerHTML = QUICK_LINKS.map(function (link) {
      return '<a href="#" class="browser-quick-link" data-url="' + esc(link.url) + '">' + esc(link.label) + '</a>';
    }).join('');

    container.querySelectorAll('.browser-quick-link').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        var url = el.dataset.url;
        els.placeholder.style.display = 'none';
        els.frame.style.display = 'block';
        navigate(url);
      });
    });
  }

  // ── Public API ──────────────────────────────────────────────────────────

  return {
    init: init,
    navigate: navigate,
    refresh: refresh,
    goBack: goBack,
    goForward: goForward,
    goHome: goHome,
    openExternal: openExternal,
    renderHistory: renderBrowserHistory,
    renderQuickLinks: renderQuickLinks,
    getState: function () { return state; }
  };
})();
