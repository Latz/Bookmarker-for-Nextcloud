/**
 * Unit tests for the saveBookmark service-worker module
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/lib/apiCall.js', () => ({ default: vi.fn() }));
vi.mock('../../src/lib/storage.js', () => ({ store_data: vi.fn(), load_data: vi.fn() }));
vi.mock('../../src/lib/cache.js', () => ({
  cacheGet: vi.fn(),
  cacheTempAdd: vi.fn(),
  invalidateBookmarkCache: vi.fn(),
}));
vi.mock('../../src/background/modules/browser/notification.js', () => ({
  notifyUser: vi.fn(),
}));

import apiCall from '../../src/lib/apiCall.js';
import { load_data, store_data } from '../../src/lib/storage.js';
import {
  cacheGet,
  cacheTempAdd,
  invalidateBookmarkCache,
} from '../../src/lib/cache.js';
import { notifyUser } from '../../src/background/modules/browser/notification.js';
import { normalizeUrl } from '../../src/lib/urlNormalizer.js';
import { saveBookmark } from '../../src/background/modules/bookmarks/saveBookmark.js';

const BASE = 'index.php/apps/bookmarks/public/rest/v2/bookmark';
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('saveBookmark', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.chrome = { action: { setBadgeText: vi.fn() } };
    apiCall.mockResolvedValue({ status: 'success' });
    store_data.mockResolvedValue(undefined);
    load_data.mockResolvedValue(undefined);
    cacheGet.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a new bookmark with POST when there is no bookmark ID', async () => {
    const data = new URLSearchParams({ url: 'https://example.com' });

    await saveBookmark(data, ['1'], 0);

    expect(apiCall).toHaveBeenCalledWith(BASE, 'POST', data);
  });

  it('updates an existing bookmark with PUT', async () => {
    const data = new URLSearchParams({ url: 'https://example.com' });

    await saveBookmark(data, ['1'], 42);

    expect(apiCall).toHaveBeenCalledWith(`${BASE}/42`, 'PUT', data);
  });

  it('shows the badge while saving and clears it afterwards', async () => {
    await saveBookmark(new URLSearchParams(), [], 0);

    expect(chrome.action.setBadgeText.mock.calls).toEqual([
      [{ text: '💾' }],
      [{ text: '' }],
    ]);
  });

  it('stores the selected folders and notifies the user', async () => {
    const response = { status: 'success' };
    apiCall.mockResolvedValue(response);

    await saveBookmark(new URLSearchParams(), ['3', '4'], 0);

    expect(store_data).toHaveBeenCalledWith('options', {
      folderIDs: ['3', '4'],
    });
    expect(notifyUser).toHaveBeenCalledWith(response);
  });

  describe('bookmark check cache', () => {
    it('invalidates the exact and the normalized URL after a successful save', async () => {
      const data = new URLSearchParams({ url: 'https://www.example.com/a/' });

      await saveBookmark(data, [], 0);

      const keys = invalidateBookmarkCache.mock.calls.map(([key]) => key);
      expect(keys).toContain('https://www.example.com/a/');
      expect(keys).toContain(normalizeUrl('https://www.example.com/a/'));
    });

    it('leaves the cache alone when the save failed', async () => {
      apiCall.mockResolvedValue({ status: 'error' });

      await saveBookmark(new URLSearchParams({ url: 'https://example.com' }), [], 0);

      expect(invalidateBookmarkCache).not.toHaveBeenCalled();
    });
  });

  describe('keyword cache update', () => {
    it('adds only tags that are not cached yet, case-insensitively', async () => {
      cacheGet.mockResolvedValue(['NASA']);
      const data = new URLSearchParams();
      data.append('tags[]', 'nasa');
      data.append('tags[]', 'Rockets');

      await saveBookmark(data, [], 0);
      await flush();

      expect(cacheTempAdd).toHaveBeenCalledWith('keywords', ['Rockets']);
    });

    it('records the last-used time of every saved tag, cached or not', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(1000);
      load_data.mockResolvedValue({ old: 5 });
      cacheGet.mockResolvedValue(['NASA']);
      const data = new URLSearchParams();
      data.append('tags[]', 'NASA');
      data.append('tags[]', 'Rockets');

      await saveBookmark(data, [], 0);
      await flush();

      expect(store_data).toHaveBeenCalledWith('misc', {
        tagLastUsed: { old: 5, nasa: 1000, rockets: 1000 },
      });
    });

    it('keeps the times of both saves when two overlap', async () => {
      let stored = {};
      load_data.mockImplementation(async () => structuredClone(stored));
      store_data.mockImplementation(async (store, values) => {
        if (store === 'misc') stored = values.tagLastUsed;
      });

      await Promise.all([
        saveBookmark(new URLSearchParams({ 'tags[]': 'one' }), [], 0),
        saveBookmark(new URLSearchParams({ 'tags[]': 'two' }), [], 0),
      ]);
      await flush();

      expect(Object.keys(stored).sort()).toEqual(['one', 'two']);
    });

    it('still caches new tags when storing the times fails', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      load_data.mockRejectedValue(new Error('storage down'));

      await saveBookmark(new URLSearchParams({ 'tags[]': 'new' }), [], 0);
      await flush();

      expect(cacheTempAdd).toHaveBeenCalledWith('keywords', ['new']);
      spy.mockRestore();
    });

    it('does nothing when no tags were saved', async () => {
      const data = new URLSearchParams();
      data.append('tags[]', '');

      await saveBookmark(data, [], 0);
      await flush();

      expect(cacheGet).not.toHaveBeenCalled();
      expect(cacheTempAdd).not.toHaveBeenCalled();
    });

    it('is skipped when the save failed', async () => {
      apiCall.mockResolvedValue({ status: 'error' });
      const data = new URLSearchParams();
      data.append('tags[]', 'new');

      await saveBookmark(data, [], 0);
      await flush();

      expect(cacheTempAdd).not.toHaveBeenCalled();
    });

    it('logs a cache failure instead of throwing', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      cacheGet.mockRejectedValue(new Error('idb down'));
      const data = new URLSearchParams();
      data.append('tags[]', 'new');

      await expect(saveBookmark(data, [], 0)).resolves.toBeUndefined();
      await flush();

      expect(spy).toHaveBeenCalledWith(
        'Error updating cache:',
        expect.objectContaining({ message: 'idb down' }),
      );
    });
  });
});
