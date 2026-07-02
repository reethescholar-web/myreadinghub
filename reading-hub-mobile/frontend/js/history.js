/**
 * History module — local reading history management.
 *
 * Tracks:
 *   - Recently opened entries (library)
 *   - Recently visited pages (browser)
 *   - Continue Reading suggestions
 *   - Last Read timestamps
 *
 * All data is stored locally in localStorage.
 * Synchronization with Google Sheets is NOT needed for history data.
 * This keeps history available offline and avoids cluttering the sheet.
 */

// ── Recently Opened Entries ────────────────────────────────────────────────

/**
 * Record that an entry was opened.
 * @param {string} entryId - The entry's ID
 * @param {string} title - The entry's title
 */
function recordEntryOpened(entryId, title) {
  addToHistory(entryId, title);
}

/**
 * Get recently opened entries for the Continue Reading section.
 * Returns entries that exist in the current library data.
 * @param {Array} libraryData - Current library entries
 * @param {number} [limit=5] - Max items to return
 * @returns {Array} Recent entries with { id, title, entry }
 */
function getRecentEntries(libraryData, limit) {
  if (!limit) limit = 5;
  var history = getHistory();
  var result = [];
  var seen = {};

  history.forEach(function (h) {
    if (result.length >= limit) return;
    if (seen[h.id]) return;
    var entry = libraryData.find(function (b) { return b.ID === h.id; });
    if (entry) {
      seen[h.id] = true;
      result.push({ id: h.id, title: h.title, entry: entry });
    }
  });

  return result;
}

/**
 * Get the most recently read entry.
 * @param {Array} libraryData
 * @returns {object|null}
 */
function getLastRead(libraryData) {
  var history = getHistory();
  if (history.length === 0) return null;
  var entry = libraryData.find(function (b) { return b.ID === history[0].id; });
  return entry || null;
}

// ── Browser Page History ───────────────────────────────────────────────────

/**
 * Record that a browser page was visited.
 * @param {string} url
 * @param {string} title
 */
function recordPageVisited(url, title) {
  addBrowserHistory(url, title);
}

/**
 * Get recently visited browser pages.
 * @param {number} [limit=10]
 * @returns {Array}
 */
function getRecentPages(limit) {
  if (!limit) limit = 10;
  return getBrowserHistory().slice(0, limit);
}

// ── Continue Reading Helper ────────────────────────────────────────────────

/**
 * Find entries that have a Link set and are currently "Reading".
 * These are prime candidates for "Continue Reading".
 * @param {Array} libraryData
 * @param {number} [limit=3]
 * @returns {Array}
 */
function getContinueReading(libraryData, limit) {
  if (!limit) limit = 3;
  return libraryData
    .filter(function (b) { return b.Status === 'Reading' && b.Link; })
    .slice(0, limit);
}

// ── Native Bridge ──────────────────────────────────────────────────────────

/**
 * Called by the native Android/iOS layer after metadata extraction.
 * Receives extracted metadata and populates the Add Entry form.
 */
window.applySharedMetadata = function applySharedMetadata(metadata) {
  hideLoader();
  if (!metadata) return;

  if (metadata.title)    byId('title').value = metadata.title;
  if (metadata.author)   byId('author').value = metadata.author;
  if (metadata.coverUrl) byId('cover').value = metadata.coverUrl;
  if (metadata.type)     byId('type').value = metadata.type;
  if (metadata.status) {
    state.entryStatus = metadata.status;
    renderStatusButtons();
  }
  if (metadata.chapter)  byId('current').value = metadata.chapter;
  toast('Metadata extracted! Review and save.');
};
