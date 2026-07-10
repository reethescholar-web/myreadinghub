/**
 * storage.js — the only file that touches localStorage.
 *
 * Trimmed down on purpose: just enough to remember your API URL/token so
 * you're not re-entering it every visit, and a small "recently opened"
 * history for the Home tab. No offline write queue, no page-cache, no
 * browser bookmarks — this app assumes you're online when you use it,
 * same as any normal website.
 */
const Storage = (function () {
  const KEYS = {
    CONFIG: "rh_config",
    HISTORY: "rh_history"
  };

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn("Storage read failed for " + key, err);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn("Storage write failed for " + key, err);
      return false;
    }
  }

  // ── Config (API URL / token) ────────────────────────────────────────
  function getConfig() { return read(KEYS.CONFIG, { API_URL: "", API_TOKEN: "" }); }
  function setConfig(config) { return write(KEYS.CONFIG, config); }

  // ── Reading history (recently opened / last read) ──────────────────
  function defaultHistory() { return { recentlyOpened: [] }; }
  function getHistory() { return read(KEYS.HISTORY, defaultHistory()); }
  function recordOpened(entry) {
    const history = getHistory();
    const record = { id: entry.ID, title: entry.Title, timestamp: Date.now() };
    history.recentlyOpened = [record].concat(
      history.recentlyOpened.filter(function (r) { return r.id !== entry.ID; })
    ).slice(0, 8);
    write(KEYS.HISTORY, history);
  }

  return {
    getConfig: getConfig,
    setConfig: setConfig,
    getHistory: getHistory,
    recordOpened: recordOpened
  };
})();
