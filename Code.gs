/**
 * Reading Hub — Apps Script Backend
 * Phase 1: REST API layer
 *
 * All original business logic (getEntries, addEntry, updateEntry, deleteEntry,
 * getTags, saveTags, incrementRereadability) is preserved byte-for-byte.
 * What's new is the routing layer at the bottom: doGet/doPost now also act as
 * a JSON REST API, so the mobile app can call this script with fetch() instead
 * of google.script.run.
 *
 * ── SETUP ──────────────────────────────────────────────────────────────────
 * 1. Paste this whole file into your Apps Script project, replacing Code.gs.
 * 2. Set an API token so randoms with the URL can't read/write your sheet:
 *      Project Settings → Script Properties → add key "API_TOKEN" with any
 *      long random string as the value (e.g. generate one with
 *      https://www.uuidgenerator.net/ or just mash your keyboard).
 *    If you skip this, the API stays open to anyone with the URL — fine for
 *    quick testing, not fine for a real deploy.
 * 3. Deploy → New deployment → type "Web app".
 *      Execute as: Me
 *      Who has access: Anyone
 *    (Even with "Anyone", nobody gets in without your API_TOKEN, since every
 *    request is checked against it below.)
 * 4. Copy the deployment URL (ends in /exec). That's your API_URL for the
 *    mobile app and the updated index.html.
 * ───────────────────────────────────────────────────────────────────────────
 */

const SHEET_NAME = "Library";
const TAGS_SHEET_NAME = "Tags";
const SPREADSHEET_ID = "1zEGuRTHMf-6m04bBWQ8G9aiLYAXwuiaNx4_OUC62hCc";

const LIBRARY_HEADERS = [
  "ID", "Title", "Author", "Type", "Genre", "Status", "Rating", "Progress",
  "Couple", "Tags", "Favorite", "CoverUrl", "DateAdded", "Link", "Notes",
  "Rereadability", "LastCookedDate"
];

// ─────────────────────────────────────────────────────────────────────────
// EXISTING BUSINESS LOGIC — unchanged from the original project
// ─────────────────────────────────────────────────────────────────────────

function getSpreadsheet_() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getSheet_(name) {
  const sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('Missing sheet: "' + name + '"');
  return sheet;
}

function getHeaders_(sheet) {
  return sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), LIBRARY_HEADERS.length))
    .getDisplayValues()[0]
    .map(function (header) { return String(header || "").trim(); })
    .filter(String);
}

function normalizeEntry_(entry) {
  const value = entry || {};
  return {
    ID: value.ID || generateID(),
    Title: value.Title || "",
    Author: value.Author || "",
    Type: value.Type || "",
    Genre: value.Genre || "",
    Status: value.Status || "Queued",
    Rating: value.Rating || "",
    Progress: value.Progress || "",
    Couple: value.Couple || "",
    Tags: value.Tags || "",
    Favorite: String(value.Favorite).toLowerCase() === "true",
    CoverUrl: value.CoverUrl || "",
    DateAdded: value.DateAdded || new Date(),
    Link: value.Link || "",
    Notes: value.Notes || "",
    Rereadability: value.Rereadability || 0,
    LastCookedDate: value.LastCookedDate || ""
  };
}

function getEntries() {
  const sheet = getSheet_(SHEET_NAME);
  const data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return [];
  const headers = data[0].map(function (header) { return String(header || "").trim(); });
  return data.slice(1)
    .filter(function (row) { return row.some(String); })
    .map(function (row) {
      const entry = {};
      headers.forEach(function (header, index) { if (header) entry[header] = row[index] || ""; });
      return entry;
    });
}

function addEntry(form) {
  const sheet = getSheet_(SHEET_NAME);
  const entry = normalizeEntry_(form);
  const row = getHeaders_(sheet).map(function (header) {
    return entry[header] !== undefined ? entry[header] : "";
  });
  sheet.appendRow(row);
  saveTags(entry.Tags);
  return entry;
}

function updateEntry(updated) {
  const sheet = getSheet_(SHEET_NAME);
  const data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return "Not found";
  const headers = data[0].map(function (header) { return String(header || "").trim(); });
  const idIndex = headers.indexOf("ID");
  if (idIndex === -1) throw new Error('Missing "ID" header in Library sheet.');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(updated.ID)) {
      const row = headers.map(function (header, index) {
        if (header === "ID") return data[i][index];
        if (header === "DateAdded") return updated.DateAdded || data[i][index];
        return updated[header] !== undefined ? updated[header] : data[i][index];
      });
      sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
      saveTags(updated.Tags);
      return "Updated";
    }
  }
  return "Not found";
}

function deleteEntry(id) {
  const sheet = getSheet_(SHEET_NAME);
  const data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return "Not found";
  const headers = data[0].map(function (header) { return String(header || "").trim(); });
  const idIndex = headers.indexOf("ID");
  if (idIndex === -1) throw new Error('Missing "ID" header in Library sheet.');

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(id)) {
      sheet.deleteRow(i + 1);
      return "Deleted";
    }
  }
  return "Not found";
}

function getTags() {
  const sheet = getSheet_(TAGS_SHEET_NAME);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat()
    .map(function (tag) { return String(tag || "").trim(); })
    .filter(String);
}

function saveTags(tagList) {
  const sheet = getSheet_(TAGS_SHEET_NAME);
  const incoming = Array.isArray(tagList) ? tagList : String(tagList || "").split(",");
  const existingLookup = getTags().reduce(function (lookup, tag) {
    lookup[String(tag).toLowerCase()] = true;
    return lookup;
  }, {});

  incoming.map(function (tag) { return String(tag || "").trim(); })
    .filter(String)
    .forEach(function (tag) {
      const key = tag.toLowerCase();
      if (!existingLookup[key]) {
        sheet.appendRow([tag]);
        existingLookup[key] = true;
      }
    });
  return true;
}

function incrementRereadability(id) {
  const sheet = getSheet_(SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return false;
  const headers = data[0].map(function (header) { return String(header || "").trim(); });
  const idIndex = headers.indexOf("ID");
  const rereadIndex = headers.indexOf("Rereadability");
  const dateIndex = headers.indexOf("LastCookedDate");
  if (idIndex === -1 || rereadIndex === -1 || dateIndex === -1) {
    throw new Error('Library sheet needs "ID", "Rereadability", and "LastCookedDate" headers.');
  }

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(id)) {
      const current = Number(data[i][rereadIndex] || 0);
      sheet.getRange(i + 1, rereadIndex + 1).setValue(current + 1);
      sheet.getRange(i + 1, dateIndex + 1).setValue(new Date());
      return true;
    }
  }
  return false;
}

function generateID() {
  return "ID-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
}

// ─────────────────────────────────────────────────────────────────────────
// METADATA EXTRACTION (new)
//
// This is genuinely something the backend can do that a browser can't:
// UrlFetchApp runs server-side, so it isn't subject to the CORS/same-origin
// restrictions that block a website's own fetch() or iframe from reading
// another site's HTML. We fetch the shared page's markup here, pull out its
// Open Graph / meta tags, and hand back clean JSON.
//
// This is best-effort, not guaranteed: some sites block scrapers by
// User-Agent, require JavaScript to render the title/cover at all, or sit
// behind bot protection Apps Script can't get past. When that happens this
// returns whatever partial data it found (often just a title), and the
// frontend falls back to guessing from the URL itself.
// ─────────────────────────────────────────────────────────────────────────

function fetchPageMetadata(url) {
  if (!url || !/^https?:\/\//i.test(url)) {
    throw new Error("A valid http(s) URL is required.");
  }

  const response = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    }
  });

  const status = response.getResponseCode();
  if (status >= 400) {
    throw new Error("Could not fetch that page (HTTP " + status + ").");
  }

  const html = response.getContentText();

  return {
    url: url,
    title: extractMetaContent_(html, "og:title") || extractTagText_(html, "title"),
    cover: absoluteUrl_(extractMetaContent_(html, "og:image") || extractMetaContent_(html, "twitter:image"), url),
    author: extractMetaContent_(html, "author") || extractMetaContent_(html, "article:author") || extractMetaContent_(html, "book:author"),
    description: extractMetaContent_(html, "og:description") || extractMetaContent_(html, "description"),
    siteName: extractMetaContent_(html, "og:site_name")
  };
}

function extractMetaContent_(html, key) {
  var patterns = [
    new RegExp('<meta[^>]+(?:property|name)=["\']' + escapeRegex_(key) + '["\'][^>]*content=["\']([^"\']*)["\']', "i"),
    new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + escapeRegex_(key) + '["\']', "i")
  ];
  for (var i = 0; i < patterns.length; i++) {
    var match = html.match(patterns[i]);
    if (match && match[1]) return decodeHtmlEntities_(match[1].trim());
  }
  return "";
}

function extractTagText_(html, tag) {
  var match = html.match(new RegExp("<" + tag + "[^>]*>([^<]*)</" + tag + ">", "i"));
  return match ? decodeHtmlEntities_(match[1].trim()) : "";
}

function escapeRegex_(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodeHtmlEntities_(value) {
  return String(value)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function absoluteUrl_(maybeRelative, baseUrl) {
  if (!maybeRelative) return "";
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  try {
    var base = baseUrl.match(/^https?:\/\/[^\/]+/i)[0];
    return maybeRelative.indexOf("/") === 0 ? base + maybeRelative : base + "/" + maybeRelative;
  } catch (err) {
    return maybeRelative;
  }
}

// ─────────────────────────────────────────────────────────────────────────
// NEW — REST API ROUTING LAYER
//
// Design notes:
// - GAS web apps only speak GET and POST at the top level, so both entry
//   points funnel into the same handleApi_() dispatcher.
// - doGet() keeps serving the original HTML UI when called with no
//   `action` parameter (so the old browser-based Reading Hub still works
//   untouched), and behaves as a read-only JSON API when `action` IS
//   present (handy for quickly testing an endpoint from a browser tab).
// - doPost() is the one the mobile app will use for everything, including
//   writes. The frontend should send Content-Type: text/plain — NOT
//   application/json — because Apps Script's web app endpoint doesn't
//   implement CORS preflight (OPTIONS) handling, and application/json
//   triggers a preflight that GAS can't answer. text/plain is a "simple
//   request" in CORS terms, so the browser skips preflight entirely and
//   the POST just goes through. GAS is happy to JSON.parse() the body
//   regardless of the declared content type.
// - Every request (GET or POST) must include `token` matching the
//   API_TOKEN script property, unless you deliberately leave that
//   property unset (open/dev mode).
// ─────────────────────────────────────────────────────────────────────────

const READ_ONLY_ACTIONS = { getEntries: true, getTags: true };

function doGet(e) {
  const params = (e && e.parameter) || {};
  if (params.action) {
    if (!READ_ONLY_ACTIONS[params.action]) {
      return jsonOut_({ success: false, error: "Action not allowed via GET: " + params.action });
    }
    return handleApi_(params, params.action);
  }
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Reading Hub")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  let body = {};
  try {
    const raw = e && e.postData && e.postData.contents;
    body = raw ? JSON.parse(raw) : {};
  } catch (err) {
    return jsonOut_({ success: false, error: "Invalid JSON body" });
  }
  return handleApi_(body, body.action);
}

function handleApi_(payload, action) {
  if (!checkAuth_(payload)) {
    return jsonOut_({ success: false, error: "Unauthorized" });
  }
  if (!action) {
    return jsonOut_({ success: false, error: "Missing action" });
  }

  try {
    let result;
    switch (action) {
      case "getEntries":
        result = getEntries();
        break;
      case "addEntry":
        result = addEntry(payload.data);
        break;
      case "updateEntry":
        result = updateEntry(payload.data);
        break;
      case "deleteEntry":
        result = deleteEntry(payload.id);
        break;
      case "incrementRereadability":
        result = incrementRereadability(payload.id);
        break;
      case "getTags":
        result = getTags();
        break;
      case "saveTags":
        result = saveTags(payload.tags);
        break;
      case "fetchMetadata":
        result = fetchPageMetadata(payload.url);
        break;
      default:
        return jsonOut_({ success: false, error: "Unknown action: " + action });
    }
    return jsonOut_({ success: true, data: result });
  } catch (err) {
    return jsonOut_({ success: false, error: err.message });
  }
}

function checkAuth_(payload) {
  const expected = PropertiesService.getScriptProperties().getProperty("API_TOKEN");
  if (!expected) return true; // no token configured — open/dev mode, see setup notes above
  return payload && payload.token === expected;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
