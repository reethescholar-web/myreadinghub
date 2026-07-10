# Reading Hub — Simple Web App

This is the stripped-down version: a normal website, no native app, no PWA
install machinery beyond what iOS gives you for free with "Add to Home
Screen." Dropped from the previous build: the in-app Browser tab (iframe
embedding fights iOS Safari anyway), Android Share Target (Safari doesn't
support it at all), offline write queue, and service worker.

## What's here

- `Code.gs` — same backend as before (unchanged), including the
  `fetchMetadata` action for auto-filling title/cover/author from a pasted link.
- `index.html`, `css/styles.css`, `js/*.js` — the site itself.
- `icons/` — used for the home-screen icon on iOS/Android.

## Deploy

1. **Backend**: paste `Code.gs` into your Apps Script project (same as
   before), set the `API_TOKEN` script property, deploy as a Web App
   (Execute as: Me, Who has access: Anyone), copy the `/exec` URL.
2. **Frontend**: upload everything except `Code.gs` to GitHub Pages (or any
   static host) — same steps as last time: create a repo, upload the files
   keeping the `css/`/`js/`/`icons/` folders intact, enable Pages in
   Settings → Pages → Deploy from branch → main → root.
3. Open the site, paste in your API URL/token when prompted (or via the ⚙️
   button any time).

## Using it on iPhone

Open the site in Safari, tap the **Share** button, then **Add to Home
Screen**. That gives you a proper icon on your home screen and opens
full-screen without Safari's address bar — about as close to "an app" as a
website gets without actually building one, and it needs no extra
configuration on your end.

## What changed vs. the previous build

| Removed | Why |
|---|---|
| Browser tab | iOS Safari (and most reading sites) block iframe embedding; the button was more confusing than useful |
| Share Target | Safari has no equivalent to Android's Web Share Target API — nothing to hook into |
| Offline write queue / cache | Added complexity for a feature you don't need if you're always online when reading |
| Service worker (`sw.js`) | Existed only to support offline mode and the share target; nothing left for it to do |

Everything else — library, tags, search, add/edit/delete, the metadata
detect button, recently-opened history, book of the week/month/year,
rereadability tracking — works exactly as before.

If down the road you want the native Android/iOS app back on the table
(Phases 3–5 from the original plan), this same `Code.gs` backend carries
over unchanged — only the frontend shell would need to grow again.
