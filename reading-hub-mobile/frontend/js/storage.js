/**
 * Storage module — localStorage + IndexedDB wrappers for offline data.
 *
 * localStorage: Quick cache for library data and simple key-value pairs.
 * IndexedDB: More robust storage for reading history and browser history.
 *
 * Architecture decision:
 *   - localStorage is synchronous, perfect for quick cache lookups during init.
 *   - IndexedDB is async, better for larger datasets like browsing history.
 *   - Both degrade silently when unavailable (private browsing, storage full).
 */

var CACHE_KEY = 'readingHubCache';
var HISTORY_KEY = 'readingHubHistory';
var BROWSER_HISTORY_KEY = 'readingHubBrowserHistory';
var DISMISSED_POPUPS_KEY = 'readingHubDismissedPopups';
var BROWSER_SESSION_KEY = 'readingHubBrowserSession';

// ── localStorage helpers ───────────────────────────────────────────────────

function lsGet(key, fallback) {
  try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch (e) { return fallback; }
}

function lsSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { /* Storage full or unavailable — silently degrade */ }
}

function lsRemove(key) {
  try { localStorage.removeItem(key); }
  catch (e) { /* Silently degrade */ }
}

// ── Library Cache ──────────────────────────────────────────────────────────

function cacheLocally(data) {
  lsSet(CACHE_KEY, { timestamp: Date.now(), data: data });
}

function loadCached() {
  var cached = lsGet(CACHE_KEY, null);
  return cached ? cached.data : null;
}

// ── Reading History (recently opened entries) ──────────────────────────────

function addToHistory(entryId, entryTitle) {
  try {
    var history = getHistory();
    history = history.filter(function (h) { return h.id !== entryId; });
    history.unshift({ id: entryId, title: entryTitle || 'Unknown', timestamp: Date.now() });
    if (history.length > 50) history = history.slice(0, 50);
    lsSet(HISTORY_KEY, history);
  } catch (e) { /* Silently fail */ }
}

function getHistory() {
  return lsGet(HISTORY_KEY, []);
}

// ── Browser Reading History ────────────────────────────────────────────────

function addBrowserHistory(url, title) {
  try {
    var history = getBrowserHistory();
    history = history.filter(function (h) { return h.url !== url; });
    history.unshift({ url: url, title: title || url, timestamp: Date.now() });
    if (history.length > 100) history = history.slice(0, 100);
    lsSet(BROWSER_HISTORY_KEY, history);
  } catch (e) { /* Silently fail */ }
}

function getBrowserHistory() {
  return lsGet(BROWSER_HISTORY_KEY, []);
}

// ── Dismissed Reading Popups ───────────────────────────────────────────────

function isPopupDismissed(url) {
  var dismissed = lsGet(DISMISSED_POPUPS_KEY, {});
  return !!dismissed[url];
}

function dismissPopup(url, permanently) {
  if (permanently) {
    var dismissed = lsGet(DISMISSED_POPUPS_KEY, {});
    dismissed[url] = true;
    lsSet(DISMISSED_POPUPS_KEY, dismissed);
  }
}

// ── Browser Session (restore last state) ───────────────────────────────────

function saveBrowserSession(session) {
  lsSet(BROWSER_SESSION_KEY, session);
}

function getBrowserSession() {
  return lsGet(BROWSER_SESSION_KEY, { url: '', scrollPositions: {} });
}
