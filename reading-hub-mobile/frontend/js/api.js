/**
 * API module — Google Apps Script REST API client.
 *
 * All communication with the backend (Google Sheets) goes through this module.
 * Uses fetch() instead of google.script.run for cross-origin compatibility.
 *
 * Architecture:
 *   Google Sheets (database)
 *   → Google Apps Script (REST API via doPost)
 *   → fetch() from PWA
 */

var CONFIG = {
  // Replace with your actual Apps Script web app URL
  API_URL: "https://script.google.com/macros/s/AKfycbxLqeowwOvtUiZxLG9S84yOagpy-fcHb78fM0vHzqfEP_0Bl4qBd-B5Ab0A8VXorV3d/exec"
};

/**
 * Send a request to the Apps Script REST API.
 * @param {string} action - The API action name (e.g. "getEntries", "addEntry")
 * @param {object|string} [data] - Optional payload data
 * @returns {Promise<object>} The response data
 */
async function api(action, data) {
  var payload = { action: action };
  if (data !== undefined) payload.data = data;

  var response = await fetch(CONFIG.API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  var result = await response.json();
  if (!result.success) {
    throw new Error(result.error || 'Request failed');
  }
  return result.data;
}
