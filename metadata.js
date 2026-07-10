/**
 * metadata.js — turning a pasted URL into a usable library entry.
 *
 *  1. guessChapterFromUrl — instant, no network, pure string matching.
 *  2. fetchRemoteMetadata — calls the Apps Script backend's fetchMetadata
 *     action, which fetches the page server-side (not subject to browser
 *     CORS) and reads its Open Graph tags. Best-effort: some sites block
 *     scrapers or render titles client-side with JS, in which case this
 *     falls back to guessing a title from the URL slug.
 */
const Metadata = (function () {
  const CHAPTER_PATTERNS = [
    /chapter[-_ ]?(\d+(?:\.\d+)?)/i,
    /\bc(?:h)?[-_]?(\d+(?:\.\d+)?)\b/i,
    /\/(\d+(?:\.\d+)?)(?:[/?#]|$)/
  ];

  function guessChapterFromUrl(url) {
    if (!url) return null;
    for (let i = 0; i < CHAPTER_PATTERNS.length; i++) {
      const match = url.match(CHAPTER_PATTERNS[i]);
      if (match) return match[1];
    }
    return null;
  }

  function guessTitleFromUrl(url) {
    try {
      const parsed = new URL(url);
      const segments = parsed.pathname.split("/").filter(Boolean).reverse();
      const candidate = segments.find(function (seg) {
        return /[a-zA-Z]/.test(seg) && !/^\d+$/.test(seg);
      });
      if (!candidate) return "";
      return candidate
        .replace(/\.\w+$/, "")
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    } catch (err) {
      return "";
    }
  }

  function fetchRemoteMetadata(url) {
    return API.fetchMetadata(url).then(function (meta) {
      return {
        url: url,
        title: (meta && meta.title) || guessTitleFromUrl(url),
        cover: (meta && meta.cover) || "",
        author: (meta && meta.author) || "",
        description: (meta && meta.description) || ""
      };
    }).catch(function (err) {
      console.warn("Metadata fetch failed, falling back to URL guess:", err);
      return { url: url, title: guessTitleFromUrl(url), cover: "", author: "", description: "" };
    });
  }

  return {
    guessChapterFromUrl: guessChapterFromUrl,
    guessTitleFromUrl: guessTitleFromUrl,
    fetchRemoteMetadata: fetchRemoteMetadata
  };
})();
