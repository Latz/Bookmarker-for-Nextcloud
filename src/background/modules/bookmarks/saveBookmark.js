// @ts-check
import apiCall from '../../../lib/apiCall.js';
import { load_data, store_data } from '../../../lib/storage.js';
import {
  cacheGet,
  cacheTempAdd,
  invalidateBookmarkCache,
} from '../../../lib/cache.js';
import { normalizeUrl } from '../../../lib/urlNormalizer.js';
import { notifyUser } from '../browser/notification.js';

/**
 * Saves a bookmark by making an API call to create a new bookmark or update an existing one.
 * It also stores the last selected folders, displays a notification to the user based on the response from the API call,
 * and, on success, adds any newly-used tags to the keyword-suggestion cache.
 * @param {object} data - The data of the bookmark to be saved.
 * @param {array} folderIDs - The IDs of the folders where the bookmark should be saved.
 * @param {number} bookmarkID - The ID of the bookmark to be updated, if it exists.
 * @returns {Promise<void>}
 */
export async function saveBookmark(data, folderIDs, bookmarkID) {
  // A positive ID means the page is already bookmarked: update it in place
  // (PUT on the bookmark's own URL). Otherwise create a new one (POST on the
  // collection URL).
  const endpoint =
    bookmarkID > 0
      ? `index.php/apps/bookmarks/public/rest/v2/bookmark/${bookmarkID}`
      : 'index.php/apps/bookmarks/public/rest/v2/bookmark';
  const method = bookmarkID > 0 ? 'PUT' : 'POST';

  let response;
  // Disk badge on the toolbar icon as progress feedback: the popup has
  // already closed, so this is the only sign that the save is running.
  chrome.action.setBadgeText({ text: '💾' });
  try {
    response = await apiCall(endpoint, method, data);
    // The save itself is done; failing to remember the folders must not turn it
    // into a reported failure.
    await store_data('options', { folderIDs }).catch((error) => {
      console.error('Error storing last folders:', error);
    });
  } catch (error) {
    // Normalise a thrown error into the same shape apiCall returns for
    // failures, so notifyUser below handles both paths identically.
    response = { status: 'error', statusText: error?.message ?? String(error) };
  } finally {
    // Always cleared, otherwise a throw leaves the badge stuck on the disk icon.
    chrome.action.setBadgeText({ text: '' });
  }
  // Success or error notification (which one is decided by response.status).
  void notifyUser(response);

  if (response.status === 'success') afterSuccessfulSave(data);
}

/**
 * Cache upkeep after a successful save (popup or zen mode): newly used tags
 * join the keyword suggestions, and the stale "is this URL bookmarked?" answer
 * is dropped. Not awaited: the user already has their notification, and a
 * cache failure is only logged.
 * @param {string} data - The saved bookmark's form data (URLSearchParams-compatible).
 */
export function afterSuccessfulSave(data) {
  updateKeywordCache(data).catch((error) => {
    console.error('Error updating cache:', error);
  });
  invalidateBookmarkChecks(data);
}

/**
 * Drops the cached "is this URL bookmarked?" result for the saved page, so the
 * next popup open sees the new state instead of the pre-save answer. The check
 * is cached under the exact or the normalized URL (depending on fuzzy
 * matching), so both are cleared.
 * @param {object} data - The saved bookmark's form data (URLSearchParams-compatible).
 */
function invalidateBookmarkChecks(data) {
  const url = new URLSearchParams(data).get('url');
  if (!url) return;
  for (const key of new Set([url, normalizeUrl(url)])) {
    // invalidateBookmarkCache logs its own errors and never rejects.
    void invalidateBookmarkCache(key);
  }
}

// Tail of the queue of pending rememberTagUse calls.
let tagTimesQueue = Promise.resolve();

/**
 * Stores when the tags were last used: the popup suggests recent ones first.
 * @param {Array<string>} tags
 * @returns {Promise<void>}
 */
async function rememberTagUse(tags) {
  const lastUsed = (await load_data('misc', 'tagLastUsed')) ?? {};
  const now = Date.now();
  for (const tag of tags) lastUsed[tag.toLowerCase()] = now;
  await store_data('misc', { tagLastUsed: lastUsed });
}

/**
 * Adds any newly-used tags from a save to the keyword-suggestion cache.
 * Runs in the service worker (not the popup) so it isn't cut off by
 * `window.close()` -- the popup's own attempt at this raced its teardown.
 * @param {object} data - The saved bookmark's form data (URLSearchParams-compatible).
 * @returns {Promise<void>}
 */
async function updateKeywordCache(data) {
  // The tags travel as repeated `tags[]` fields; drop empty entries.
  const keywords = new URLSearchParams(data)
    .getAll('tags[]')
    .filter((tag) => tag.length > 0);
  if (keywords.length === 0) return;

  // Queued: two overlapping saves would both read the same map and the later
  // write would drop the earlier one's times. A failure only costs the order.
  tagTimesQueue = tagTimesQueue
    .then(() => rememberTagUse(keywords))
    .catch((error) => {
      console.error('Error storing tag usage times:', error);
    });
  await tagTimesQueue;

  // Compare case-insensitively so "JavaScript" is not added next to "javascript".
  const cachedTags = new Set(
    (await cacheGet('keywords')).map((tag) => tag.toLowerCase()),
  );
  const newTags = keywords.filter((tag) => !cachedTags.has(tag.toLowerCase()));
  if (newTags.length > 0) await cacheTempAdd('keywords', newTags);
}
