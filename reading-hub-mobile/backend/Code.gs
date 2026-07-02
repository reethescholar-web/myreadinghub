/**
 * Reading Hub — Google Apps Script REST API
 *
 * Architecture:
 *   Google Sheets (database)
 *   → Google Apps Script (REST API via doPost)
 *   → Mobile App (fetch / WebView)
 *
 * This file preserves ALL existing business logic from the original
 * google.script.run version, while adding a JSON REST API layer via doPost().
 *
 * Deployment:
 *   1. Open Apps Script editor (Extensions > Apps Script)
 *   2. Copy this entire file into Code.gs
 *   3. Deploy > New deployment > Web app
 *   4. Execute as: Me
 *   5. Who has access: Anyone
 *   6. Copy the deployment URL — that's your API_URL
 */

// ── Configuration ──────────────────────────────────────────────────────────

var CONFIG = {
  SHEET_NAME: "Library",
  TAGS_SHEET_NAME: "Tags",
  SPREADSHEET_ID: "1zEGuRTHMf-6m04bBWQ8G9aiLYAXwuiaNx4_OUC62hCc",
  LIBRARY_HEADERS: [
    "ID", "Title", "Author", "Type", "Genre", "Status", "Rating", "Progress",
    "Couple", "Tags", "Favorite", "CoverUrl", "DateAdded", "Link", "Notes",
    "Rereadability", "LastCookedDate"
  ]
};

// ── doGet / doPost — Entry Points ──────────────────────────────────────────

/**
 * Serves the HTML frontend when visiting in a browser.
 * Keep this for testing / backward compatibility.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle("Reading Hub")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * REST API entry point.
 * All mobile-app requests arrive here as POST with JSON body:
 *   { "action": "functionName", "data": { ... } }
 *
 * Response format:
 *   { "success": true,  "data": <result> }
 *   { "success": false, "error": "message" }
 */
function doPost(e) {
  try {
    var params = JSON.parse(e.postData.contents);
    var action = String(params.action || "").trim();
    var data   = params.data;
    var id     = params.id;

    var result;

    switch (action) {

      case "getEntries":
        result = getEntries();
        break;

      case "addEntry":
        result = addEntry(data);
        break;

      case "updateEntry":
        result = updateEntry(data);
        break;

      case "deleteEntry":
        result = deleteEntry(id);
        break;

      case "incrementRereadability":
        result = incrementRereadability(id);
        break;

      case "getTags":
        result = getTags();
        break;

      case "saveTags":
        result = saveTags(data);
        break;

      default:
        throw new Error("Unknown action: '" + action + "'");
    }

    return jsonResponse_(true, result);

  } catch (err) {
    return jsonResponse_(false, null, err.message || "Internal error");
  }
}

// ── JSON Response Helper ───────────────────────────────────────────────────

function jsonResponse_(success, data, error) {
  var payload = {};
  payload.success = success;
  if (data  !== null && data  !== undefined) payload.data  = data;
  if (error !== null && error !== undefined) payload.error = error;
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

// ════════════════════════════════════════════════════════════════════════════
// BELOW: Identical business logic — UNCHANGED from the original
// ════════════════════════════════════════════════════════════════════════════

function getSpreadsheet_() {
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) throw new Error('Missing sheet: "' + name + '"');
  return sheet;
}

function getHeaders_(sheet) {
  return sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), CONFIG.LIBRARY_HEADERS.length))
    .getDisplayValues()[0]
    .map(function (header) { return String(header || "").trim(); })
    .filter(String);
}

function normalizeEntry_(entry) {
  var value = entry || {};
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
  var sheet = getSheet_(CONFIG.SHEET_NAME);
  var data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return [];
  var headers = data[0].map(function (header) { return String(header || "").trim(); });
  return data.slice(1)
    .filter(function (row) { return row.some(String); })
    .map(function (row) {
      var entry = {};
      headers.forEach(function (header, index) { if (header) entry[header] = row[index] || ""; });
      return entry;
    });
}

function addEntry(form) {
  var sheet = getSheet_(CONFIG.SHEET_NAME);
  var entry = normalizeEntry_(form);
  var row = getHeaders_(sheet).map(function (header) {
    return entry[header] !== undefined ? entry[header] : "";
  });
  sheet.appendRow(row);
  saveTags(entry.Tags);
  return entry;
}

function updateEntry(updated) {
  var sheet = getSheet_(CONFIG.SHEET_NAME);
  var data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return "Not found";
  var headers = data[0].map(function (header) { return String(header || "").trim(); });
  var idIndex = headers.indexOf("ID");
  if (idIndex === -1) throw new Error('Missing "ID" header in Library sheet.');

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(updated.ID)) {
      var row = headers.map(function (header, index) {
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
  var sheet = getSheet_(CONFIG.SHEET_NAME);
  var data = sheet.getDataRange().getDisplayValues();
  if (data.length <= 1) return "Not found";
  var headers = data[0].map(function (header) { return String(header || "").trim(); });
  var idIndex = headers.indexOf("ID");
  if (idIndex === -1) throw new Error('Missing "ID" header in Library sheet.');

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(id)) {
      sheet.deleteRow(i + 1);
      return "Deleted";
    }
  }
  return "Not found";
}

function getTags() {
  var sheet = getSheet_(CONFIG.TAGS_SHEET_NAME);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat()
    .map(function (tag) { return String(tag || "").trim(); })
    .filter(String);
}

function saveTags(tagList) {
  var sheet = getSheet_(CONFIG.TAGS_SHEET_NAME);
  var incoming = Array.isArray(tagList) ? tagList : String(tagList || "").split(",");
  var existingLookup = getTags().reduce(function (lookup, tag) {
    lookup[String(tag).toLowerCase()] = true;
    return lookup;
  }, {});

  incoming.map(function (tag) { return String(tag || "").trim(); })
    .filter(String)
    .forEach(function (tag) {
      var key = tag.toLowerCase();
      if (!existingLookup[key]) {
        sheet.appendRow([tag]);
        existingLookup[key] = true;
      }
    });
  return true;
}

function incrementRereadability(id) {
  var sheet = getSheet_(CONFIG.SHEET_NAME);
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return false;
  var headers = data[0].map(function (header) { return String(header || "").trim(); });
  var idIndex = headers.indexOf("ID");
  var rereadIndex = headers.indexOf("Rereadability");
  var dateIndex = headers.indexOf("LastCookedDate");
  if (idIndex === -1 || rereadIndex === -1 || dateIndex === -1) {
    throw new Error('Library sheet needs "ID", "Rereadability", and "LastCookedDate" headers.');
  }

  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idIndex]) === String(id)) {
      var current = Number(data[i][rereadIndex] || 0);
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
