/**
 * API.js — the only file that talks to the network.
 *
 * Wraps the Apps Script REST backend from Code.gs. Every call sends
 * Content-Type: text/plain (not application/json) on purpose — Apps Script
 * web apps don't implement CORS preflight (OPTIONS) handling, so a JSON
 * content-type would trigger a preflight request that fails before the
 * real POST ever goes out. text/plain counts as a CORS "simple request",
 * so the browser skips preflight, and Apps Script parses the raw body as
 * JSON regardless of what content-type header was declared.
 */
const API = (function () {
  let config = Storage.getConfig();
  if (window.READING_HUB_CONFIG) {
    // A native shell (Android/iOS) can inject this before app.js runs to
    // skip the manual setup prompt entirely.
    config = window.READING_HUB_CONFIG;
    Storage.setConfig(config);
  }

  function isConfigured() {
    return !!config.API_URL;
  }

  function ensureConfig() {
    if (!config.API_URL) {
      const url = window.prompt("Enter your Reading Hub API URL (the Apps Script Web App /exec URL):");
      if (url) config.API_URL = url.trim();
    }
    if (config.API_URL && !config.API_TOKEN) {
      const token = window.prompt("Enter your API token (leave blank if you did not set one):");
      if (token) config.API_TOKEN = token.trim();
    }
    Storage.setConfig(config);
    return isConfigured();
  }

  function getConfig() { return Object.assign({}, config); }
  function setConfig(next) {
    config = Object.assign({}, config, next);
    Storage.setConfig(config);
  }

  function call(action, payload) {
    if (!config.API_URL) {
      return Promise.reject(new Error("No API URL configured."));
    }
    const body = Object.assign({ action: action, token: config.API_TOKEN }, payload || {});
    return fetch(config.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json || !json.success) {
          throw new Error((json && json.error) || "Request failed.");
        }
        return json.data;
      });
  }

  // Typed wrappers matching each Code.gs action 1:1
  function getEntries() { return call("getEntries"); }
  function addEntry(data) { return call("addEntry", { data: data }); }
  function updateEntry(data) { return call("updateEntry", { data: data }); }
  function deleteEntry(id) { return call("deleteEntry", { id: id }); }
  function incrementRereadability(id) { return call("incrementRereadability", { id: id }); }
  function getTags() { return call("getTags"); }
  function saveTags(tags) { return call("saveTags", { tags: tags }); }
  function fetchMetadata(url) { return call("fetchMetadata", { url: url }); }

  return {
    isConfigured: isConfigured,
    ensureConfig: ensureConfig,
    getConfig: getConfig,
    setConfig: setConfig,
    call: call,
    getEntries: getEntries,
    addEntry: addEntry,
    updateEntry: updateEntry,
    deleteEntry: deleteEntry,
    incrementRereadability: incrementRereadability,
    getTags: getTags,
    saveTags: saveTags,
    fetchMetadata: fetchMetadata
  };
})();
