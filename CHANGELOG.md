# Changelog

## [0.34.0] — 2026-12-16

### Added

- Tag suggestions in the popup list recently used tags first. Usage times are recorded from this version on, so the order builds up as bookmarks are saved.
- AI tab: a stored model that is missing from the provider's model list is marked "no longer listed by the provider".

### Changed

- New default AI models, replacing retired or outdated ones: Claude `claude-haiku-5-5`, OpenAI `gpt-6-luna`, OpenRouter `openai/gpt-6-luna`, Gemini `gemini-3.5-flash-lite`, Groq `openai/gpt-oss-20b`. A model that is already stored is kept: if AI suggestions stopped working, choose a new model in the AI tab.
- AI tab: the info box and the colours of the cheap models are up to date with the providers' prices of December 2026 (new: OpenAI Luna/Terra, Claude Fable/Mythos, Gemini 4).
- The popup fills in faster on Next.js pages with a lot of embedded data: only the tags are passed on, not the whole data block.
- Opening the popup no longer reads the whole extension storage first.
- Updated dependencies.

### Fixed

- The title similarity check no longer rates titles with the same characters in a different order as identical.

## [0.33.0] — 2026-11-08

### Added

- **AI suggestions** for tags and description (popup and zen mode), with several providers (Claude, OpenAI, OpenRouter, Mistral, DeepSeek, Groq, Ollama, custom), a Test button per provider, per-page answer cache, and usage statistics (requests, tokens, estimated cost) per provider.
- AI tab shows the cheapest models of each provider, with an optional weekly switch to a cheaper model.
- Keywords are now merged from all page sources (meta, JSON-LD, `rel="tag"`/`rel="category"` links, dataLayer scripts) instead of using only the first one found.

### Fixed

- Login and options are now kept in `chrome.storage.local` instead of IndexedDB. Browsers that clear site data on exit (e.g. Vivaldi) no longer forget the login on every restart. Existing data is migrated once.
- Updating an existing bookmark keeps its folders and tags; the duplicate check looks up the exact URL first, then the fuzzy match.
- The bookmark check cache is invalidated after saving.
- The bookmark form and AI suggestions also work on pages the browser does not allow extensions to script (e.g. the Web Store).
- Expired keyword/folder caches are served while being refreshed in the background, so the popup does not wait for the server.
- Several keyword extraction fixes (single meta keyword without dividers, keywords made only of dividers, JSON-LD in all article types, dataLayer scripts).

- Added the missing `storage` permission. Without it `chrome.storage` does not exist in the extension, so the session caches for the browser theme and the notification-icon check (meant to spare a service worker cold start the offscreen round trip and two fetches) silently never worked.
- Fixed the keywords field never suggesting existing Nextcloud tags: the tag endpoint returns a plain array, which was read as `{ data }` and cached as empty. Failed tag/folder fetches are no longer cached for 24h, and broken cache entries are refetched.
- Fixed the keywords dropdown not appearing when typing a tag that is already in the field.
- Fixed the Tagify stylesheet never being included in the built extension; the keywords field now also has a border and focus outline matching the other inputs.
- Fixed a background error during keyword extraction on pages with SVG `<script>` elements or empty meta keyword tags.
- Fixed "Clear Cache" in options throwing a `VersionError` and silently doing nothing, caused by an out-of-date DB version number left over from an unrelated schema bump. The cache DB version/schema is now shared between `cache.js` and `storage.js` so they can't drift apart again.
- Moved the keyword-suggestion cache update from the popup to the background script, fixing a race with `window.close()` that could drop newly-used tags.
- Tightened the save-success check for the keyword cache so a failed or timed-out save no longer pollutes it with tags that were never actually saved.

## JS Modernization (ES2025/ES2026) — 2026-06-26

### Syntax Upgrades

- **Async/await throughout** — Replaced `.then()/.catch()` chains with `async`/`await` in `background.js`, `getData.js`, `saveBookmarks.js` (`Promise.all` + destructuring), and `zenMode.js`.
- **Spread over Object.assign** — `Object.assign(target, source)` → `target = { ...target, ...source }` in `getData.js` (×2).
- **Destructuring** — `chrome.tabs.query(...).then(tabs => tabs[0])` → `const [activeTab] = await chrome.tabs.query(...)`.
- **Object.entries iteration** — `for (let key in item)` → `for (const [key, value] of Object.entries(item))` in `storage.js`.
- **for…of with break** — `.every()` used as a side-effect loop with early exit replaced by `for...of` + `break` in `getKeywords.js`.
- **map/join over string concatenation** — `forEach +=` HTML-building loops replaced with `map().join('')` in `getFolders.js` and `saveBookmarks.js`.

### Performance Optimizations

- **URLSearchParams** — Query-string building loops in `zenMode.js` and `saveBookmarks.js` replaced with `URLSearchParams` + `.append()` + `.toString()`.
- **Lazy regex** — Greedy `(.*)` patterns replaced with `(.*?)` and `([^"]*)` in `getKeywords.js` to prevent catastrophic backtracking on malformed page content.

### Security Hardening

- **innerHTML → textContent** — All `element.innerHTML = i18nString` assignments in `login.js`, `hydrateForm.js`, and `popup.js` replaced with `element.textContent` to prevent XSS via i18n string injection.
- **innerHTML → DOM construction** — `document.body.innerHTML = \`<div>...\`` in `popup.js` and `innerHTML = '<pre>...</pre>'` in `displayJson.js` replaced with `createElement`/`textContent`/`replaceChildren` chains.
- **replaceChildren for clears** — `element.innerHTML = ''` clear patterns replaced with `element.replaceChildren()` in `background.js`, `hydrateForm.js`, and `popup.js`.

### Type Definitions

- **@ts-check added** to 11 files: `background.js`, `getData.js`, `zenMode.js`, `getFolders.js`, `saveBookmarks.js`, `storage.js`, `getKeywords.js`, `login.js`, `displayJson.js`, `hydrateForm.js`, `popup.js`.

### Test Updates (self-healing)

- `tests/zenMode.test.js` — Updated query-string assertions to match URLSearchParams encoding (`+` for spaces, `%5B%5D` for `[]`).
- `tests/login.test.js` — Updated `innerHTML` assertions to `textContent`.
- `tests/hydrateForm.test.js` — Added `replaceChildren`/`append` to mock elements; updated `innerHTML` assertions to `textContent`.
- `tests/popup.test.js` — Added `replaceChildren`/`append`/child-tracking to mock elements; updated button-retrieval assertions from `appendChild` to `replaceChildren`.

## 0.32.0 — 2026-03-25

### Improvements

- **Better keyword extraction** — JSON-LD keyword extraction refactored into a dedicated helper with improved handling of `@graph` articles, comma-separated strings, `termCode` arrays, and `mainEntity.keywords`.
- **GitHub topic detection** — Improved GitHub topic tag selectors to match current and legacy GitHub DOM structures.
- **Request cancellation** — Opening the popup now cancels any still-running previous request for the same tab, preventing stale responses from overwriting fresh ones.
- **Pre-flight URL validation** — Non-bookmarkable URLs (`chrome://`, `chrome-extension://`, `about:`, `data:`, `blob:`, `javascript:`) are rejected immediately before any network call.
- **Request deduplication** — Duplicate in-flight requests for the same URL are deduplicated so the server is not hit twice.
- **Accessibility improvements** — Options page zen-mode controls now have `aria-label` attributes and proper `<label>` elements for screen reader compatibility.

### Fixes

- **SonarCloud S6582** — Replaced `!credentials || !credentials.server` with optional chaining `!credentials?.server` in `warmupConnection()`.

## 0.31.0 — 2026-03-24

### Major Improvements

- **Zen mode now works reliably** — The context menu click event was silently dropped on SW cold-starts because the `onClicked` listener was registered inside an async function after multiple awaits. Moved listener to top-level so Chrome delivers events reliably per MV3 spec.
- **Zen mode toggle in Options page** — Added "Enable Zen Mode" checkbox to the Zen tab so users can enable/disable zen mode directly from Options, without needing to right-click the extension icon.
- **SW connection warm-up** — On every service worker startup, a background `GET bookmark` request primes the TCP/TLS connection, auth header cache, and network timeout cache before the user opens the popup. Reduces popup latency on first interaction.
- **Session cache for SW cold-starts** — Browser theme and error icon availability are now persisted to `chrome.storage.session` so cold-starting service workers skip expensive offscreen roundtrips and fetch calls.

### Minor Improvements

- **`cbx_zenDisplayNotification` setting is now respected** — The "Show success notification in zen mode" option was saved to storage but never read. Zen mode now skips the success notification when the setting is off; errors always notify regardless.
- **Parallel credential and zen-mode checks in popup** — Credential lookup and zen-mode state read now run in parallel on popup open instead of sequentially.
- **Batch option fetching** — Multiple option reads consolidated into single `getOptions([...])` calls in `hydrateForm.js` and `getKeywords.js` to reduce IndexedDB round-trips.
- **DocumentFragment for folder rendering** — Folder list insertion uses `DocumentFragment` instead of `innerHTML` manipulation for better DOM performance.
- **Connection pool for IndexedDB** — Both the main Bookmarker DB and the cache DB use connection pools to avoid repeated open/close cycles.
- **Offscreen document readiness signal** — Replaced fixed 100 ms delays with a proper ready-signal handshake from the offscreen document.
- **Parallel offscreen setup and tab content fetch** — Offscreen document creation and tab content fetch now run concurrently.
- **Already-bookmarked check** — Extension checks the Nextcloud server on popup open and shows whether the current page is already bookmarked.

### Fixes

- **Zen mode popup flash** — `window.close()` was called before `chrome.runtime.sendMessage()` in the popup's zenMode function. The popup page context was destroyed before the message fired, so the bookmark was never saved. Fixed order.
- **URL field invisible on first install** — Storage default used `cbx_showURL` but `hydrateForm` read `cbx_showUrl` (case mismatch). URL field now shows correctly after a fresh install.
- **Keyword search depth slider broken** — Storage key was `input_headlinesDepth` but `getKeywords` read `input_headings_slider`. Renamed to match; slider value now reaches keyword extraction.
- **`clearData()` crash** — Invalid `createObjectStore` calls inside `clearData()` caused a `TypeError`. Removed the invalid calls.
- **HTTP errors silently swallowed in `apiCall.js`** — Variable shadowing caused HTTP error responses to return `{}` instead of `{ status: 'error', statusText }`. Errors now propagate correctly to `notifyUser`.
- **Bookmark check result cached when server unreachable** — A failed server check (network error) was cached as "not bookmarked", causing the extension to stop checking on subsequent opens. Failed checks are no longer cached.
- **`cbx_zenDisplayNotification` write unreliable** — `store_data` calls in the context menu click handler were fire-and-forget without `.catch`. Added `.catch(() => {})` for robustness.
- **`setZenModeMenu` try/catch** — Added error handling so `contextMenus.update` calls in `setZenModeMenu` don't throw when the menu item doesn't exist yet during a cold SW start.

## [0.30.1] - 2024-06-18
## Added
- Notification requires interaction if bookmark could not be stored
## Fixed
- Changed notification icon if bookmark could not be saved
- i18n strings

## [0.30] - 2024-04-15
...

## [0.2.1] - 2024-03-01
## Added
- Timeout for Login Flow
## Fixed
- Styling for keyword input field
- Made error message more decent

## [0.2] - 2024-02-22
## Added
- Second public release

## [0.16.8] - 2023-10-18
### Added
- First public release

## [0.0] - 2021-09-18
### Added
* Started project 

