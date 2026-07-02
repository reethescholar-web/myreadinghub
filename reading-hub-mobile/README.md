# Reading Hub — Mobile Application

A native mobile wrapper for the Reading Hub personal library tracker, backed by Google Sheets and Google Apps Script.

## Architecture

```
Google Sheets (database)
    ↓
Google Apps Script (REST API via doPost/doGet)
    ↓
Mobile App (Android: WebView / iOS: WKWebView)
    ↓
Bundled HTML frontend (fetch() instead of google.script.run)
```

### Key Design Decisions

| Decision | Why |
|---|---|
| **WebView architecture** | Preserves the existing HTML/CSS/JS frontend — no rewrite needed. |
| **Bundled HTML** | HTML is bundled inside the app for reliability and offline access. Update by re-deploying the app. |
| **fetch() over google.script.run** | google.script.run only works inside the Apps Script editor. fetch() works from any context. |
| **Native API client (backup)** | AppsScriptApi.kt / ApiClient.swift exist for background sync but the primary path is fetch() from WebView. |
| **SharedPreferences / UserDefaults cache** | Simple key-value storage is sufficient for personal library data. No SQLite/Room needed. |
| **Share Intents** | Native share sheet integration — Android ACTION_SEND + iOS Share Extension — for URL sharing. |
| **Metadata extraction** | Done natively (not in JS) to avoid CORS issues when fetching shared URLs. |

---

## Phase 1: Deploy the REST API Backend

1. Open your Google Apps Script project (Extensions > Apps Script).
2. Replace the entire `Code.gs` with the content from `backend/Code.gs`.
3. Deploy:
   - Click **Deploy > New deployment**
   - **Type:** Web app
   - **Execute as:** Me
   - **Who has access:** Anyone
   - Click **Deploy**
4. Copy the deployment URL: `https://script.google.com/macros/s/.../exec`

This URL is your `API_URL`. You'll need it for the frontend config.

### API Endpoints

All requests use POST with JSON body:

```json
{ "action": "getEntries" }
{ "action": "addEntry", "data": { ... } }
{ "action": "updateEntry", "data": { ... } }
{ "action": "deleteEntry", "id": "..." }
{ "action": "incrementRereadability", "id": "..." }
{ "action": "getTags" }
{ "action": "saveTags", "data": "tag1,tag2" }
```

Response format:

```json
{ "success": true, "data": ... }
{ "success": false, "error": "message" }
```

---

## Phase 2: Configure the Frontend

In `frontend/index.html`, find this line:

```javascript
var API_URL = "YOUR_APPS_SCRIPT_DEPLOYMENT_URL";
```

Replace it with your actual Apps Script deployment URL.

---

## Phase 3: Android App

### Project Structure

```
android/
├── build.gradle.kts              # Project-level build config
├── settings.gradle.kts           # Project settings
├── gradle.properties             # Gradle properties
├── gradle/wrapper/               # Gradle wrapper
└── app/
    ├── build.gradle.kts          # App-level build config
    ├── proguard-rules.pro        # ProGuard rules
    └── src/main/
        ├── AndroidManifest.xml
        ├── assets/
        │   └── index.html        # Bundled frontend
        ├── java/com/readinghub/
        │   ├── ReadingHubApp.kt          # Application class
        │   ├── MainActivity.kt           # WebView host
        │   ├── WebAppBridge.kt           # JS ↔ Native bridge
        │   ├── ShareReceiverActivity.kt  # Share intent handler
        │   ├── api/
        │   │   └── AppsScriptApi.kt      # Native HTTP client
        │   ├── model/
        │   │   └── BookEntry.kt          # Data model
        │   └── data/
        │       ├── CacheManager.kt       # Offline cache
        │       └── ReadingHistoryManager.kt  # Local history
        └── res/
            ├── layout/activity_main.xml
            ├── values/{colors,themes,strings,configs}.xml
            ├── drawable/{ic_launcher_*}.xml
            ├── mipmap-*/{ic_launcher,ic_launcher_round}.xml
            └── xml/network_security_config.xml
```

### Setup Instructions

1. Open **Android Studio**
2. **File > New > Import Project** → select the `android/` folder
3. Wait for Gradle sync
4. Update `app/src/main/res/values/configs.xml` with your API URL:
   ```xml
   <string name="api_url">https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec</string>
   ```
5. Replace `app/src/main/assets/index.html` with your configured frontend
6. **Build > Generate Signed Bundle / APK**
7. Install on device

### Key Android Architecture

- **MainActivity** loads the HTML from assets in a WebView
- **WebAppBridge** exposes native functions to JavaScript via `@JavascriptInterface`
- **ShareReceiverActivity** receives `ACTION_SEND` intents and forwards URLs to the WebView
- **CacheManager** stores library data in SharedPreferences for offline access
- **ReadingHistoryManager** tracks recently opened entries locally

### WebView Configuration

```kotlin
// Enables fetch() from file:// to https://
settings.allowFileAccessFromFileURLs = true
settings.allowUniversalAccessFromFileURLs = true
settings.domStorageEnabled = true
```

---

## Phase 4: iOS App

### Project Structure

```
ios/
├── ReadingHub.xcodeproj/         # (Create in Xcode)
└── ReadingHub/
    ├── AppDelegate.swift
    ├── SceneDelegate.swift
    ├── ViewController.swift          # WKWebView host
    ├── WebAppBridge.swift            # JS ↔ Native bridge
    ├── OfflineCacheManager.swift     # Offline cache
    ├── ReadingHistoryManager.swift   # Local history
    ├── BookEntry.swift               # Data model
    ├── ApiClient.swift               # Native HTTP client
    ├── index.html                    # Bundled frontend
    ├── Info.plist
    ├── base.lproj/
    │   └── LaunchScreen.storyboard
    ├── Assets.xcassets/
    │   ├── Contents.json
    │   ├── AppIcon.appiconset/
    │   └── AccentColor.colorset/
    └── ReadingHubShareExtension/     # Share target
        ├── ShareViewController.swift
        ├── Info.plist
        └── MainInterface.storyboard
```

### Setup Instructions

1. Open **Xcode**
2. **File > New > Project** → iOS > App → Name: `ReadingHub`
3. Set Interface: `Storyboard`, Language: `Swift`
4. After creation, replace the generated files with the files from `ios/ReadingHub/`
5. Add the `index.html` to the app bundle (drag it into Xcode, ensure "Copy items if needed")
6. Add the Share Extension target:
   - **File > New > Target** → iOS > Share Extension
   - Name: `ReadingHubShareExtension`
   - Replace generated files with `ios/ReadingHubShareExtension/*`
7. In `Info.plist`, update `CFBundleURLTypes > CFBundleURLSchemes` to `readinghub`
8. Set your bundle identifier (e.g., `com.yourname.readinghub`)
9. Build and run

### Key iOS Architecture

- **ViewController** hosts the WKWebView with bundled HTML
- **WebAppBridge** handles metadata extraction natively (URLSession + HTML parsing)
- **ShareViewController** is the iOS Share Extension that forwards URLs to the main app via `readinghub://` URL scheme
- **SceneDelegate** handles incoming URL contexts and the `readinghub://` custom scheme

### WKWebView Configuration

```swift
// Enables fetch() from file:// to https://
config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
config.setValue(true, forKey: "allowUniversalAccessFromFileURLs")
```

---

## Phase 5-7: Features

### Share Intent (Phase 5)

| Platform | Implementation |
|---|---|
| **Android** | `ShareReceiverActivity` receives `ACTION_SEND` with `text/plain` |
| **iOS** | `ReadingHubShareExtension` appears in the share sheet, forwards via `readinghub://` URL scheme |

The flow:
1. User taps Share in any app
2. Selects Reading Hub from the share sheet
3. App receives the URL, extracts metadata (title, cover, type, chapter)
4. Opens the Add Entry page with auto-filled fields

### Metadata Extraction (Phase 6)

Extracted from the shared URL's HTML:

| Field | Source |
|---|---|
| Title | `<meta property="og:title">` or `<title>` |
| Cover | `<meta property="og:image">` |
| Description | `<meta property="og:description">` |
| Type | Domain-based inference (mangadex→Manga, ao3→Fanfic, etc.) |
| Chapter | URL pattern matching (`/chapter-82`, `c82`, `/82`) |

### Offline Cache (Phase 7)

- Library data is cached as JSON in SharedPreferences (Android) / UserDefaults (iOS)
- When offline, the WebView loads from cache via `AndroidBridge.getCachedData()`
- When online, changes sync automatically via fetch()
- Reading history is stored locally only (never sent to Google Sheets)

---

## Phase 8: Native Feel Checklist

| Feature | Implementation |
|---|---|
| Splash Screen | ✅ Android: `core-splashscreen` API / iOS: `LaunchScreen.storyboard` |
| App Icon | ✅ Adaptive icon (Android) / AppIcon asset (iOS) |
| Pull to Refresh | ✅ `SwipeRefreshLayout` (Android) / `UIRefreshControl` (iOS) |
| Haptic Feedback | ✅ `VibrationEffect` (Android) / `UIImpactFeedbackGenerator` (iOS) |
| Loading Indicators | ✅ WebView progress bar + spinner overlay |
| Dark Mode | Supported via CSS `prefers-color-scheme` |
| Offline Detection | ✅ `navigator.onLine` + offline banner |
| Native Navigation | ✅ Back gesture, swipe navigation |
| Smooth Animations | ✅ Hardware acceleration, CSS transitions |

---

## Customization

### Changing the API URL

- **Frontend:** Edit `var API_URL` in `index.html`
- **Android:** Edit `app/src/main/res/values/configs.xml`
- **iOS:** Edit `ApiClient.swift` default URL

### Changing the App Theme

- **Colors:** Edit `:root` CSS variables in `index.html`
- **Android theme:** Edit `res/values/themes.xml` and `colors.xml`
- **iOS theme:** Edit `AccentColor.colorset` and ViewController background

---

## Deployment Checklist

- [ ] Deploy Apps Script as web app (execute as Me, access: Anyone)
- [ ] Copy deployment URL into the frontend's `API_URL`
- [ ] Bundle the frontend into both apps
- [ ] Generate Android signed APK/AAB
- [ ] Build iOS archive via Xcode
- [ ] Install on personal devices

---

## File Index

```
root/
├── backend/Code.gs                     # Phase 1: REST API
├── frontend/index.html                 # Phase 2: fetch() frontend
├── android/                            # Phase 3: Android app
└── ios/                                # Phase 4: iOS app
    ├── ReadingHub/                     #     Main app target
    └── ReadingHubShareExtension/       #     Share extension
```
