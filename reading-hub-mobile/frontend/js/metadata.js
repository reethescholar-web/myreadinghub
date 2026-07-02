/**
 * Metadata module — automatic metadata extraction from URLs and page content.
 *
 * Strategy:
 *   1. On "Sure why not" click, try to extract metadata from the iframe's current
 *      page via postMessage (if the page cooperates).
 *   2. Fall back to URL-based pattern matching (domain, path patterns).
 *   3. If the native bridge (Android/iOS) is available, delegate to it.
 *
 * Security note: We never attempt to bypass X-Frame-Options or CSP headers.
 * Metadata extraction from iframed content is inherently limited by the
 * same-origin policy. The primary extraction path is URL-based pattern matching,
 * which works regardless of embedding restrictions.
 */

/**
 * Known reading websites and their metadata extraction strategies.
 * Extensible — add new sites by adding entries to this map.
 */
var SUPPORTED_READING_SITES = {
  'mangadex.org':      { type: 'Manga',  domain: 'mangadex' },
  'mangadex.tv':       { type: 'Manga',  domain: 'mangadex' },
  'bato.to':           { type: 'Manga',  domain: 'bato' },
  'batotoo.com':       { type: 'Manga',  domain: 'bato' },
  'vyvymanga.net':     { type: 'Manga',  domain: 'vyvymanga' },
  'myreadingmanga.info':  { type: 'Manga',  domain: 'myreadingmanga' },
  'mangago.me':        { type: 'Manga',  domain: 'mangago' },
  'novelupdates.com':  { type: 'Novel',  domain: 'novelupdates' },
  'royalroad.com':     { type: 'Novel',  domain: 'royalroad' },
  'archiveofourown.org': { type: 'Fanfic', domain: 'ao3' },
  'ao3.org':           { type: 'Fanfic', domain: 'ao3' }
};

/**
 * Check if a URL belongs to a supported reading site.
 * @param {string} url - The URL to check
 * @returns {object|null} Site info or null if unsupported
 */
function detectReadingSite(url) {
  try {
    var hostname = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    // Check for exact match or subdomain match
    for (var site in SUPPORTED_READING_SITES) {
      if (hostname === site || hostname.endsWith('.' + site)) {
        return { site: site, info: SUPPORTED_READING_SITES[site] };
      }
    }
    // Check domain-level matching
    var parts = hostname.split('.');
    if (parts.length >= 2) {
      var registeredDomain = parts.slice(-2).join('.');
      for (site in SUPPORTED_READING_SITES) {
        if (registeredDomain === site) {
          return { site: site, info: SUPPORTED_READING_SITES[site] };
        }
      }
    }
  } catch (e) {
    // Invalid URL
  }
  return null;
}

/**
 * Extract chapter number from a URL using various patterns.
 * @param {string} url - The URL to analyze
 * @returns {string|null} Detected chapter number or null
 */
function detectChapterFromUrl(url) {
  // Priority-ordered patterns for chapter detection
  var patterns = [
    /(?:chapter|ch)[-.\s]?(\d+)/i,       // chapter-82, ch82, chapter 82
    /c(\d+)(?:\/|$|[-.])/i,               // c82, c82/
    /\/vol(?:ume)?[-.\s]?\d+[-.\s]?(?:ch[-.\s]?)?(\d+)/i, // vol1ch82
    /\/(\d+)(?:\/|$)/                      // /82/ or /82 at end
  ];

  for (var i = 0; i < patterns.length; i++) {
    var match = url.match(patterns[i]);
    if (match) return match[1];
  }
  return null;
}

/**
 * Extract reading page chapter from the iframe URL context.
 * Attempts pattern matching, and if the iframe is same-origin, reads the page.
 * @param {string} url - The current URL in the browser
 * @returns {string|null} Extracted chapter or null
 */
function extractChapterFromCurrentPage(url) {
  return detectChapterFromUrl(url);
}

/**
 * Attempt to extract metadata from the page inside the iframe.
 * This only works for same-origin pages. For cross-origin pages,
 * we use URL-based extraction.
 *
 * @param {string} url - The page URL
 * @returns {Promise<object>} Extracted metadata
 */
async function extractMetadataFromPage(url) {
  var metadata = { title: '', author: '', coverUrl: '', type: '', chapter: '', status: '' };

  // 1. Try to get metadata via the iframe (same-origin only)
  var iframe = document.getElementById('browserFrame');
  if (iframe && iframe.contentDocument) {
    try {
      var doc = iframe.contentDocument;
      metadata.title = getMetaContent(doc, 'og:title') || doc.title || '';
      metadata.coverUrl = getMetaContent(doc, 'og:image') || '';
      metadata.author = getMetaContent(doc, 'book:author') || getMetaContent(doc, 'author') || '';
    } catch (e) {
      // Cross-origin — this is expected. Fall through to URL-based extraction.
      console.log('[Metadata] Iframe is cross-origin, using URL-based extraction');
    }
  }

  // 2. URL-based extraction as fallback
  if (!metadata.title) {
    metadata.title = extractTitleFromUrl(url);
  }
  if (!metadata.type) {
    metadata.type = guessTypeFromUrl(url);
  }
  metadata.chapter = detectChapterFromUrl(url) || '';

  return metadata;
}

/**
 * Extract a readable title from a URL path.
 */
function extractTitleFromUrl(url) {
  try {
    var parsed = new URL(url);
    var path = parsed.pathname.replace(/\/$/, '').split('/');
    // Try to find a meaningful segment
    var segments = path.filter(function (s) {
      return s && !/^\d+$/.test(s) && !/^chapter/i.test(s) && !/^vol/i.test(s);
    });
    if (segments.length > 0) {
      return segments[segments.length - 1]
        .replace(/[-_]/g, ' ')
        .replace(/(?:%20)/g, ' ')
        .split(' ')
        .map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); })
        .join(' ');
    }
  } catch (e) { /* Invalid URL */ }
  return '';
}

/**
 * Guess the content type from the URL domain.
 */
function guessTypeFromUrl(url) {
  try {
    var hostname = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    for (var site in SUPPORTED_READING_SITES) {
      if (hostname === site || hostname.endsWith('.' + site) || hostname.endsWith(site)) {
        return SUPPORTED_READING_SITES[site].type;
      }
    }
    if (hostname.includes('mangadex') || hostname.includes('bato') || hostname.includes('vyvymanga') || hostname.includes('myreadingmanga') || hostname.includes('mangago')) return 'Manga';
    if (hostname.includes('novelupdates') || hostname.includes('royalroad')) return 'Novel';
    if (hostname.includes('ao3') || hostname.includes('archiveofourown')) return 'Fanfic';
    if (hostname.includes('youtube') || hostname.includes('netflix')) return 'Video';
  } catch (e) { /* Invalid URL */ }
  return 'Website';
}

/**
 * Get a meta tag's content by property or name.
 */
function getMetaContent(doc, property) {
  var el = doc.querySelector('meta[property="' + property + '"], meta[name="' + property + '"]');
  return el ? el.getAttribute('content') : '';
}

/**
 * Apply extracted metadata to the Add Entry form fields.
 * @param {object} metadata - { title, author, coverUrl, type, chapter, status }
 */
function applyMetadataToForm(metadata) {
  if (metadata.title)       byId('title').value = metadata.title;
  if (metadata.author)      byId('author').value = metadata.author;
  if (metadata.coverUrl)    byId('cover').value = metadata.coverUrl;
  if (metadata.type)        byId('type').value = metadata.type;
  if (metadata.status) {
    state.entryStatus = metadata.status;
    renderStatusButtons();
  }
  if (metadata.chapter) {
    byId('current').value = metadata.chapter;
  }
  toast('Metadata extracted! Review and save.');
}
