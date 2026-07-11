# Reading Hub — Web App (Flat Structure)

Everything in this folder sits at one level — **no `css/`, `js/`, or
`icons/` subfolders**. This is deliberate: GitHub's drag-and-drop uploader
doesn't reliably preserve folder structure, which is what caused the
"styling doesn't show up" issue last time (the HTML was asking for
`css/styles.css` but the file had landed as just `styles.css` at the repo
root). With everything flat, there's no path to get wrong.

## What's in here

| File | What it is |
|---|---|
| `index.html` | The site itself |
| `styles.css` | All styling |
| `storage.js`, `api.js`, `metadata.js`, `history.js`, `app.js` | App logic, loaded in this order |
| `icon.svg`, `icon-192.png`, `icon-512.png` | Home-screen icons |
| `Code.gs` | Backend — **do NOT upload this to GitHub.** This goes into Apps Script only (see below). |
| `README.md` | This file — also don't need to upload it, but doesn't hurt if you do |

## Uploading to GitHub (do this exactly)

1. Go to your repo: `github.com/reethescholar-web/myreadinghub`
2. If there's anything already in there from before (an old `index.html`,
   a `js` or `css` folder, stray files at odd paths) — **delete all of it
   first.** Click into each file/folder, use the trash icon, commit the
   deletion. Starting clean avoids old and new files colliding.
3. Click **Add file → Upload files**
4. From your computer's file browser, select the **individual files**
   inside this folder — `index.html`, `styles.css`, `storage.js`, `api.js`,
   `metadata.js`, `history.js`, `app.js`, `icon.svg`, `icon-192.png`,
   `icon-512.png` — and drag all of them into the GitHub upload box
   **at the same time, in one drag.** Do not upload the folder itself as a
   single item; select the files inside it.
5. Skip `Code.gs` — that one's not part of the website.
6. Scroll down, click **Commit changes**.
7. Go back to the repo's main file list and confirm: `index.html`,
   `styles.css`, `storage.js`, etc. should all be sitting right next to
   each other at the top level — no folder icons among them (aside from
   `.git` internals you won't see anyway).

## Confirm it worked

Visit `https://reethescholar-web.github.io/myreadinghub/styles.css`
directly. You should see raw CSS text, not a 404 page. If you see the CSS,
your main site (`https://reethescholar-web.github.io/myreadinghub/`)
should now be styled correctly too — refresh it (hard refresh / private tab
if it still looks unstyled from caching).

## Backend reminder

`Code.gs` is unchanged from before. If you already deployed it to Apps
Script previously, you don't need to touch it again. If you're setting up
fresh: paste it into your Apps Script project, set the `API_TOKEN` script
property, deploy as a Web App (Execute as: Me, Access: Anyone), and use the
resulting `/exec` URL in the site's ⚙️ Settings.

## Bugs checked before packaging this

- All 5 JS files pass a syntax check (`node --check`)
- Every `document.getElementById(...)` / DOM id lookup in the JS matches
  an id that actually exists in `index.html` (the handful that don't are
  elements the JS creates dynamically at runtime — the edit form — which
  is expected)
- No duplicate ids, all HTML tags balanced
- No leftover `css/`, `js/`, or `icons/` path references anywhere in the
  HTML, CSS, or JS
