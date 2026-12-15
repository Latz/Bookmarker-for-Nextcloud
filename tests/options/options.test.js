/**
 * Unit tests for options.js
 * Tests the options page UI, tab switching, form initialization, and event handling
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock Chrome APIs
globalThis.chrome = {
  ...globalThis.chrome,
  i18n: {
    getMessage: vi.fn((key) => `[i18n:${key}]`),
  },
  storage: {
    ...globalThis.chrome?.storage,
    onChanged: { addListener: vi.fn() },
  },
};

// Mock Tagify - needs to be a constructor function
vi.mock('../../src/options/aiHintsBox.js', () => ({
  renderHintsBox: vi.fn(),
}));

vi.mock('../../src/options/aiUsagePanel.js', () => ({
  initAiUsage: vi.fn(),
}));

vi.mock('../../src/options/aiPanel.js', () => ({
  renderAiPanel: vi.fn(),
  setModelOptions: vi.fn(),
  showAiProvider: vi.fn(),
}));

vi.mock('@yaireo/tagify', () => {
  const mockTagifyInstance = {
    on: vi.fn(),
    addTags: vi.fn(),
    value: [],
  };
  return {
    default: vi.fn(function () {
      return mockTagifyInstance;
    }),
  };
});

// Mock modules
vi.mock('../../src/lib/aiClient.js', () => ({
  listModels: vi.fn(),
  testProvider: vi.fn(),
}));

vi.mock('../../src/lib/storage.js', () => ({
  load_data_all: vi.fn(),
  load_data: vi.fn(),
  store_data: vi.fn(),
  getOption: vi.fn(),
  initDefaults: vi.fn(),
  clearData: vi.fn(),
}));

vi.mock('../../src/background/modules/bookmarks/getFolders.js', () => ({
  getFolders: vi.fn(() =>
    Promise.resolve('<option value="1">Folder 1</option>'),
  ),
}));

vi.mock('../../src/popup/modules/fillFolders.js', () => ({
  default: vi.fn(),
  // options.js builds the zen-folder <option> elements with this rather than
  // assigning a server-built HTML string to innerHTML. Returns a plain
  // sentinel: this file's mock document has no createDocumentFragment, and
  // the value is only handed to a mocked appendChild.
  buildFolderOptions: vi.fn(() => ({ __fragment: true })),
}));

// Import after mocking
import Tagify from '@yaireo/tagify';
import { AI_PROVIDERS } from '../../src/lib/aiProviders.js';
import { setModelOptions, showAiProvider } from '../../src/options/aiPanel.js';
import { renderHintsBox } from '../../src/options/aiHintsBox.js';
import {
  load_data_all,
  load_data,
  store_data,
  getOption,
  initDefaults,
  clearData,
} from '../../src/lib/storage.js';
import { getFolders } from '../../src/background/modules/bookmarks/getFolders.js';
import { listModels, testProvider } from '../../src/lib/aiClient.js';

describe('options.js', () => {
  let mockDocument;
  let mockElements;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();

    // Create mock DOM elements
    mockElements = {
      // Tab elements
      tab_basic: {
        id: 'tab_basic',
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
      tab_advanced: {
        id: 'tab_advanced',
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
      tab_zen: {
        id: 'tab_zen',
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
      // Content elements
      content_tab_basic: {
        id: 'content_tab_basic',
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
      content_tab_advanced: {
        id: 'content_tab_advanced',
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
      content_tab_zen: {
        id: 'content_tab_zen',
        classList: {
          add: vi.fn(),
          remove: vi.fn(),
        },
      },
      // Tabs container
      tabs: {
        id: 'tabs',
        addEventListener: vi.fn(),
      },
      // Zen folders
      zen_folders: {
        id: 'zen_folders',
        innerHTML: '',
        options: [
          { value: '-1', selected: false },
          { value: '1', selected: false },
          { value: '2', selected: false },
        ],
        addEventListener: vi.fn(),
        appendChild: vi.fn(),
      },
      // Zen keywords input
      input_zenKeywords: {
        id: 'input_zenKeywords',
        value: '',
      },
      // Heading selectors
      heading_selectors: {
        id: 'heading_selectors',
        addEventListener: vi.fn(),
      },
      input_headings_slider: {
        id: 'input_headings_slider',
        value: '3',
        getAttribute: vi.fn(() => '3'),
        setAttribute: vi.fn(),
        addEventListener: vi.fn(),
      },
      // Heading numbers
      1: { id: '1', classList: { add: vi.fn(), remove: vi.fn() } },
      2: { id: '2', classList: { add: vi.fn(), remove: vi.fn() } },
      3: { id: '3', classList: { add: vi.fn(), remove: vi.fn() } },
      4: { id: '4', classList: { add: vi.fn(), remove: vi.fn() } },
      5: { id: '5', classList: { add: vi.fn(), remove: vi.fn() } },
      6: { id: '6', classList: { add: vi.fn(), remove: vi.fn() } },
      // Options content container
      content: {
        id: 'content',
        addEventListener: vi.fn(),
      },
      // Form elements
      input_networkTimeout: {
        id: 'input_networkTimeout',
        value: '3000',
        addEventListener: vi.fn(),
      },
      // AI tab (cards and panels are rendered by aiPanel.js, mocked below)
      ai_error: {
        id: 'ai_error',
        textContent: '',
        classList: { toggle: vi.fn() },
      },
      select_aiProvider: {
        id: 'select_aiProvider',
        value: 'off',
        addEventListener: vi.fn(),
      },
      ai_panels: { id: 'ai_panels' },
      ai_hints: { id: 'ai_hints' },
      ai_features: { id: 'ai_features', classList: { toggle: vi.fn() } },
      ...Object.fromEntries(
        AI_PROVIDERS.flatMap((provider) => [
          ...['ApiKey', 'Model', 'BaseUrl'].map((field) => {
            const id = `input_${provider.id}${field}`;
            return [id, { id, value: '', addEventListener: vi.fn() }];
          }),
          [
            `btn_${provider.id}Models`,
            { id: `btn_${provider.id}Models`, addEventListener: vi.fn() },
          ],
          [
            `btn_${provider.id}Test`,
            { id: `btn_${provider.id}Test`, addEventListener: vi.fn() },
          ],
          [
            `ai_test_${provider.id}`,
            {
              id: `ai_test_${provider.id}`,
              textContent: '',
              classList: { toggle: vi.fn(), remove: vi.fn() },
            },
          ],
        ]),
      ),
      // Buttons
      btn_clear_all_data: {
        id: 'btn_clear_all_data',
        type: 'submit',
        textContent: ' Clear all data ',
      },
      btn_reset_options: {
        id: 'btn_reset_options',
        type: 'submit',
        textContent: 'Reset options',
      },
      btn_forget_credentials: {
        id: 'btn_forget_credentials',
        type: 'submit',
        textContent: 'Forget credentials',
      },
      btn_clear_cache: {
        id: 'btn_clear_cache',
        type: 'submit',
        textContent: 'Clear cache',
      },
      btn_show_options: { id: 'btn_show_options' },
      btn_show_cache: { id: 'btn_show_cache' },
      // Checkboxes
      cbx_enableZen: { id: 'cbx_enableZen', type: 'checkbox', checked: false },
      cbx_autoTags: { id: 'cbx_autoTags', type: 'checkbox', checked: false },
      // I18n elements
      i18nElement1: { getAttribute: vi.fn(() => 'test_key'), innerText: '' },
      i18nElement2: { getAttribute: vi.fn(() => 'another_key'), innerText: '' },
    };

    // Mock document
    mockDocument = {
      readyState: 'complete',
      querySelectorAll: vi.fn(() => [
        mockElements.i18nElement1,
        mockElements.i18nElement2,
      ]),
      getElementById: vi.fn((id) => mockElements[id] || null),
      addEventListener: vi.fn(),
      // createElement needed for DocumentFragment-based folder rendering
      createElement: vi.fn(() => ({ innerHTML: '', content: {} })),
    };

    // Set up global document
    globalThis.document = mockDocument;
    globalThis.window = {
      open: vi.fn(),
      confirm: vi.fn(() => true),
      alert: vi.fn(),
    };
    globalThis.location = { reload: vi.fn() };

    // Set up global variables for elements accessed directly (browser creates these for IDs)
    globalThis.zen_folders = mockElements.zen_folders;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    // Clean up global variables that the browser would create
    if (globalThis.zen_folders) delete globalThis.zen_folders;
  });

  describe('Document ready state handling', () => {
    it('should initialize when document readyState is complete', async () => {
      // Setup mocks for initialization
      load_data.mockResolvedValue(undefined); // activeTab
      load_data_all.mockResolvedValue([]); // optionsData
      getOption.mockResolvedValue(false); // zenModeEnabled
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');
      load_data.mockResolvedValue(undefined); // zenFolderIDs

      // Import and trigger the onreadystatechange handler
      await import('../../src/options/options.js');

      // Trigger the ready state handler
      const onreadystatechange = mockDocument.onreadystatechange;
      if (onreadystatechange) {
        await onreadystatechange();
      }

      // Verify i18n elements were processed
      expect(mockDocument.querySelectorAll).toHaveBeenCalledWith('[i18n-data]');
      expect(mockElements.i18nElement1.innerText).toBe('[i18n:test_key]');
      expect(mockElements.i18nElement2.innerText).toBe('[i18n:another_key]');
    });

    it('should not initialize when document readyState is not complete', async () => {
      mockDocument.readyState = 'loading';

      // Import the module
      await import('../../src/options/options.js');

      // The readyState handler should not trigger initialization
      expect(mockElements.content.addEventListener).not.toHaveBeenCalled();
    });
  });

  describe('Tab switching', () => {
    beforeEach(async () => {
      load_data.mockResolvedValue(undefined); // activeTab
      load_data_all.mockResolvedValue([]); // optionsData
      getOption.mockResolvedValue(false); // zenModeEnabled
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');
      load_data.mockResolvedValue(undefined); // zenFolderIDs

      await import('../../src/options/options.js');

      // Trigger the ready state handler
      const onreadystatechange = mockDocument.onreadystatechange;
      if (onreadystatechange) {
        await onreadystatechange();
      }
    });

    it('should load stored active tab on initialization', async () => {
      // Reset and setup for this specific test
      vi.resetModules();
      load_data.mockImplementation((store, key) => {
        if (key === 'activeTab') return Promise.resolve('tab_advanced');
        if (key === 'zenFolderIDs') return Promise.resolve(['-1']);
        return Promise.resolve(undefined);
      });
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();

      // Verify the stored tab is activated
      expect(mockElements.tab_basic.classList.remove).toHaveBeenCalledWith(
        'tab-active',
      );
      expect(mockElements.tab_advanced.classList.add).toHaveBeenCalledWith(
        'tab-active',
      );
      expect(
        mockElements.content_tab_advanced.classList.remove,
      ).toHaveBeenCalledWith('hidden');
    });

    it('should handle tab click to switch content', async () => {
      // Get the click handler
      const tabsClickHandler =
        mockElements.tabs.addEventListener.mock.calls[0][1];

      // Simulate clicking on tab_advanced
      tabsClickHandler({ target: mockElements.tab_advanced });

      // Verify tab switching
      expect(mockElements.tab_advanced.classList.add).toHaveBeenCalledWith(
        'tab-active',
      );
      expect(mockElements.tab_basic.classList.remove).toHaveBeenCalledWith(
        'tab-active',
      );
      expect(mockElements.content_tab_basic.classList.add).toHaveBeenCalledWith(
        'hidden',
      );
      expect(
        mockElements.content_tab_advanced.classList.remove,
      ).toHaveBeenCalledWith('hidden');

      // Verify active tab was stored
      expect(store_data).toHaveBeenCalledWith('options', {
        activeTab: 'tab_advanced',
      });
    });

    it('should not switch if clicking the same tab', async () => {
      const tabsClickHandler =
        mockElements.tabs.addEventListener.mock.calls[0][1];

      // Reset the mock to clear previous calls
      vi.clearAllMocks();

      // Simulate clicking on the already active tab
      tabsClickHandler({ target: mockElements.tab_basic });

      // Should not call store_data since tab didn't change
      // The code checks activeTab === event.target, which compares references
      // Since our mock objects are the same reference, it should return early
      // Note: The test verifies that no class changes occur for the same tab
      expect(mockElements.tab_basic.classList.add).not.toHaveBeenCalled();
      expect(mockElements.tab_basic.classList.remove).not.toHaveBeenCalled();
    });
  });

  describe('Zen folders selection', () => {
    beforeEach(async () => {
      load_data.mockImplementation((store, key) => {
        if (key === 'zenFolderIDs') return Promise.resolve(['1', '2']);
        return Promise.resolve(undefined);
      });
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue(
        '<option value="1">Folder 1</option><option value="2">Folder 2</option>',
      );

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
    });

    it('should fill zen folders selection box', async () => {
      expect(getFolders).toHaveBeenCalledWith(true);
      // DocumentFragment-based rendering: appendChild is called with template.content
      expect(mockElements.zen_folders.appendChild).toHaveBeenCalled();
    });

    it('should select previously stored folders', async () => {
      // Verify that the options with values '1' and '2' are selected
      expect(mockElements.zen_folders.options[1].selected).toBe(true);
      expect(mockElements.zen_folders.options[2].selected).toBe(true);
    });

    it('should store selected folders on change', async () => {
      // Setup options with selection
      mockElements.zen_folders.options = [
        { value: '-1', selected: false },
        { value: '1', selected: true },
        { value: '2', selected: true },
      ];

      // Get the change handler
      const changeHandler =
        mockElements.zen_folders.addEventListener.mock.calls[0][1];

      // Simulate change event
      changeHandler({ target: mockElements.zen_folders });

      // Verify folders are stored
      expect(store_data).toHaveBeenCalledWith('options', {
        zenFolderIDs: ['1', '2'],
      });
    });

    it('should default to -1 if no folders stored', async () => {
      vi.resetModules();
      load_data.mockImplementation((store, key) => {
        if (key === 'zenFolderIDs') return Promise.resolve(undefined);
        return Promise.resolve(undefined);
      });
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="-1">All</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();

      // Should default to -1
      expect(mockElements.zen_folders.options[0].selected).toBe(true);
    });
  });

  describe('Zen keywords (Tagify)', () => {
    let mockTagifyInstance;

    beforeEach(async () => {
      // Create a new mock instance for each test
      mockTagifyInstance = {
        on: vi.fn(),
        addTags: vi.fn(),
        whitelist: [],
        value: [{ value: 'tag1' }, { value: 'tag2' }],
      };

      // Reset the mock and set up a new instance
      Tagify.mockImplementation(function () {
        return mockTagifyInstance;
      });

      load_data.mockImplementation((store, key) => {
        if (key === 'input_zenKeywords')
          return Promise.resolve(['keyword1', 'keyword2']);
        return Promise.resolve(undefined);
      });
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
    });

    it('should initialize Tagify on the keywords input', async () => {
      expect(Tagify).toHaveBeenCalledWith(mockElements.input_zenKeywords, {
        backspace: 'edit',
        whitelist: ['keyword1', 'keyword2'],
        dropdown: {
          maxItems: 5,
          highlightFirst: true,
          includeSelectedTags: true,
        },
      });
    });

    it('should load and add stored keywords to Tagify', async () => {
      expect(mockTagifyInstance.addTags).toHaveBeenCalledWith([
        'keyword1',
        'keyword2',
      ]);
    });

    it('should register event handlers for add and remove', async () => {
      expect(mockTagifyInstance.on).toHaveBeenCalledWith(
        'add',
        expect.any(Function),
      );
      expect(mockTagifyInstance.on).toHaveBeenCalledWith(
        'remove',
        expect.any(Function),
      );
    });

    it('should save tags when add event is triggered', async () => {
      // Get the add event handler (saveZenTags is registered last; the first
      // 'add' handler only keeps the whitelist in sync)
      const addHandler = mockTagifyInstance.on.mock.calls
        .filter((call) => call[0] === 'add')
        .pop()[1];

      // Trigger the handler
      addHandler();

      // Verify store_data was called with the tags
      expect(store_data).toHaveBeenCalledWith('options', {
        input_zenKeywords: ['tag1', 'tag2'],
      });
    });

    it('should save tags when remove event is triggered', async () => {
      // Get the remove event handler
      const removeHandler = mockTagifyInstance.on.mock.calls.find(
        (call) => call[0] === 'remove',
      )[1];

      // Trigger the handler
      removeHandler();

      // Verify store_data was called with the tags
      expect(store_data).toHaveBeenCalledWith('options', {
        input_zenKeywords: ['tag1', 'tag2'],
      });
    });

    it('adds a new tag to the whitelist once, so the dropdown can match it', () => {
      const whitelistHandler = mockTagifyInstance.on.mock.calls.find(
        (call) => call[0] === 'add',
      )[1];
      mockTagifyInstance.whitelist = ['keyword1'];

      whitelistHandler({ detail: { data: { value: 'fresh' } } });
      whitelistHandler({ detail: { data: { value: 'fresh' } } });
      whitelistHandler({ detail: { data: { value: 'keyword1' } } });

      expect(mockTagifyInstance.whitelist).toEqual(['keyword1', 'fresh']);
    });
  });

  describe('Heading slider', () => {
    beforeEach(async () => {
      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([
        { item: 'input_headings_slider', value: 3 },
      ]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
    });

    it('should set slider data attribute on initialization', async () => {
      expect(
        mockElements.input_headings_slider.setAttribute,
      ).toHaveBeenCalledWith('data', 3);
      expect(mockElements['3'].classList.add).toHaveBeenCalledWith(
        'selected_heading',
      );
    });

    it('should handle click on heading number to set slider', async () => {
      // Get the click handler
      const clickHandler =
        mockElements.heading_selectors.addEventListener.mock.calls[0][1];

      // Simulate clicking on heading number 5
      clickHandler({ target: mockElements['5'] });

      // Verify slider value is updated
      expect(mockElements.input_headings_slider.value).toBe('5');

      // Verify previous heading is deselected
      expect(mockElements['3'].classList.remove).toHaveBeenCalledWith(
        'selected_heading',
      );

      // Verify new heading is selected
      expect(mockElements['5'].classList.add).toHaveBeenCalledWith(
        'selected_heading',
      );

      // Verify data is stored
      expect(store_data).toHaveBeenCalledWith('options', {
        input_headings_slider: 5,
      });
    });

    it('should not do anything if clicking on the container itself', async () => {
      const clickHandler =
        mockElements.heading_selectors.addEventListener.mock.calls[0][1];

      // Simulate clicking on the container (not a number)
      clickHandler({ target: mockElements.heading_selectors });

      // Should not update slider or store data
      expect(store_data).not.toHaveBeenCalledWith(
        'options',
        expect.any(Object),
      );
    });

    it('should handle slider input event', async () => {
      // Get the input handler
      const inputHandler =
        mockElements.input_headings_slider.addEventListener.mock.calls[0][1];

      // Simulate slider change
      mockElements.input_headings_slider.value = '4';
      inputHandler();

      // Verify previous heading is deselected
      expect(mockElements['3'].classList.remove).toHaveBeenCalledWith(
        'selected_heading',
      );

      // Verify new heading is selected
      expect(mockElements['4'].classList.add).toHaveBeenCalledWith(
        'selected_heading',
      );

      // Verify data attribute is updated
      expect(
        mockElements.input_headings_slider.setAttribute,
      ).toHaveBeenCalledWith('data', '4');

      // Verify data is stored
      expect(store_data).toHaveBeenCalledWith('options', {
        input_headings_slider: 4,
      });
    });
  });

  describe('AI tab: provider dropdown', () => {
    const handler = (element, event) =>
      element.addEventListener.mock.calls.find((call) => call[0] === event)[1];

    beforeEach(async () => {
      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([
        { item: 'select_aiProvider', value: 'openai' },
      ]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');
      globalThis.chrome.permissions = {
        request: vi.fn().mockResolvedValue(true),
        contains: vi.fn().mockResolvedValue(false),
      };

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
      store_data.mockClear();
    });

    it('starts with the stored provider and shows its panel', () => {
      expect(mockElements.select_aiProvider.value).toBe('openai');
      expect(showAiProvider).toHaveBeenCalledWith(
        mockElements.ai_panels,
        'openai',
      );
    });

    it('shows the hints for the chosen provider, at the start and on every choice', async () => {
      expect(renderHintsBox).toHaveBeenLastCalledWith(
        mockElements.ai_hints,
        'openai',
        [],
      );

      mockElements.select_aiProvider.value = 'gemini';
      mockElements.input_geminiModel.options = [
        // stored, but no longer offered: not listed in the box
        { value: 'gemini-1.0-pro', dataset: { unlisted: 'true' } },
        { value: 'gemini-2.5-flash', dataset: {} },
        { value: 'gemini-2.5-pro', dataset: {} },
      ];
      await handler(mockElements.select_aiProvider, 'change')();
      expect(renderHintsBox).toHaveBeenLastCalledWith(
        mockElements.ai_hints,
        'gemini',
        ['gemini-2.5-flash', 'gemini-2.5-pro'],
      );

      mockElements.select_aiProvider.value = 'off';
      await handler(mockElements.select_aiProvider, 'change')();
      expect(renderHintsBox).toHaveBeenLastCalledWith(
        mockElements.ai_hints,
        'off',
        [],
      );
    });

    it('shows the suggestion switches only while a provider is chosen', async () => {
      const toggle = mockElements.ai_features.classList.toggle;
      expect(toggle).toHaveBeenLastCalledWith('hidden', false); // openai stored

      mockElements.select_aiProvider.value = 'off';
      await handler(mockElements.select_aiProvider, 'change')();
      expect(toggle).toHaveBeenLastCalledWith('hidden', true);

      mockElements.select_aiProvider.value = 'claude';
      await handler(mockElements.select_aiProvider, 'change')();
      expect(toggle).toHaveBeenLastCalledWith('hidden', false);
    });

    it('choosing a provider stores it, shows its panel and asks for the host permission', async () => {
      mockElements.input_geminiBaseUrl.value =
        'https://generativelanguage.googleapis.com/v1beta/openai';
      mockElements.select_aiProvider.value = 'gemini';

      await handler(mockElements.select_aiProvider, 'change')();

      expect(store_data).toHaveBeenCalledWith('options', {
        select_aiProvider: 'gemini',
      });
      expect(showAiProvider).toHaveBeenLastCalledWith(
        mockElements.ai_panels,
        'gemini',
      );
      expect(chrome.permissions.request).toHaveBeenCalledWith({
        origins: ['https://generativelanguage.googleapis.com/*'],
      });
    });

    it('choosing "off" stores it, hides the panels and asks for nothing', async () => {
      mockElements.select_aiProvider.value = 'off';

      await handler(mockElements.select_aiProvider, 'change')();

      expect(store_data).toHaveBeenCalledWith('options', {
        select_aiProvider: 'off',
      });
      expect(showAiProvider).toHaveBeenLastCalledWith(
        mockElements.ai_panels,
        'off',
      );
      expect(chrome.permissions.request).not.toHaveBeenCalled();
    });

    it('reports an error from the permission request instead of dropping it', async () => {
      mockElements.input_geminiBaseUrl.value = 'https://g.example.com/v1';
      chrome.permissions.request.mockRejectedValue(new Error('boom'));
      mockElements.select_aiProvider.value = 'gemini';

      await handler(mockElements.select_aiProvider, 'change')();

      expect(mockElements.ai_error.textContent).toBe('boom');
    });
  });

  describe('AI tab: models, test button, inputs', () => {
    const handler = (element, event) =>
      element.addEventListener.mock.calls.find((call) => call[0] === event)[1];
    // Click handlers fire `void loadModels()`; wait until its awaits are done.
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
    const el = (id) => mockElements[id];
    const fill = (provider, { key = '', url = '', model = '' }) => {
      el(`input_${provider}ApiKey`).value = key;
      el(`input_${provider}BaseUrl`).value = url;
      el(`input_${provider}Model`).value = model;
    };
    const clickModels = async (id) => {
      handler(el(`btn_${id}Models`), 'click')();
      await flush();
    };
    const clickTest = async (id) => {
      handler(el(`btn_${id}Test`), 'click')();
      await flush();
    };

    beforeEach(async () => {
      load_data.mockImplementation((store, key) =>
        Promise.resolve(key === 'input_networkTimeout' ? 20 : undefined),
      );
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');
      listModels.mockResolvedValue(['gpt-a', 'gpt-b']);
      testProvider.mockResolvedValue(undefined);
      globalThis.chrome.permissions = {
        request: vi.fn().mockResolvedValue(true),
        contains: vi.fn().mockResolvedValue(true),
      };

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
      store_data.mockClear();
    });

    describe('model list button', () => {
      it('needs an API key before it asks anything', async () => {
        fill('openai', { url: 'https://api.openai.com/v1' });
        await clickModels('openai');

        expect(chrome.permissions.request).not.toHaveBeenCalled();
        expect(listModels).not.toHaveBeenCalled();
        expect(el('ai_error').textContent).toBe('[i18n:aiModelsFailed]');
      });

      it('needs no key for a provider without one (Ollama)', async () => {
        fill('ollama', { url: 'http://localhost:11434/v1' });
        await clickModels('ollama');

        expect(listModels).toHaveBeenCalled();
      });

      it('says so when the host permission is refused', async () => {
        chrome.permissions.request.mockResolvedValue(false);
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await clickModels('openai');

        expect(listModels).not.toHaveBeenCalled();
        expect(el('ai_error').textContent).toBe('[i18n:aiPermissionDenied]');
      });

      it('loads the models with the typed values and fills the field', async () => {
        el('ai_error').textContent = 'old error';
        fill('openai', { key: ' sk ', url: ' https://api.openai.com/v1 ' });
        await clickModels('openai');

        expect(chrome.permissions.request).toHaveBeenCalledWith({
          origins: ['https://api.openai.com/*'],
        });
        expect(listModels).toHaveBeenCalledWith(
          'openai',
          'sk',
          'https://api.openai.com/v1',
          20,
        );
        expect(setModelOptions).toHaveBeenLastCalledWith(
          el('input_openaiModel'),
          ['gpt-a', 'gpt-b'],
        );
        expect(el('ai_error').textContent).toBe('');
      });

      it('shows why loading failed', async () => {
        listModels.mockRejectedValue(new Error('HTTP 500'));
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await clickModels('openai');

        expect(el('ai_error').textContent).toBe('[i18n:aiModelsFailed]: HTTP 500');
      });
    });

    describe('automatic model loading while typing', () => {
      beforeEach(() => vi.useFakeTimers());
      afterEach(() => vi.useRealTimers());

      const type = (id, value) => {
        el(id).value = value;
        handler(el(id), 'input')();
      };

      it('stores every field at once, trimmed', () => {
        type('input_openaiModel', ' gpt-a ');
        expect(store_data).toHaveBeenCalledWith('options', {
          input_openaiModel: 'gpt-a',
        });
      });

      it('loads once after typing in the key pauses, only checking the permission', async () => {
        el('input_openaiBaseUrl').value = 'https://api.openai.com/v1';
        type('input_openaiApiKey', 's');
        type('input_openaiApiKey', 'sk');
        await vi.advanceTimersByTimeAsync(599);
        expect(listModels).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        expect(chrome.permissions.contains).toHaveBeenCalledWith({
          origins: ['https://api.openai.com/*'],
        });
        expect(chrome.permissions.request).not.toHaveBeenCalled();
        expect(listModels).toHaveBeenCalledTimes(1);
      });

      it('does not reload when only the model is typed', async () => {
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        type('input_openaiModel', 'gpt-a');
        await vi.advanceTimersByTimeAsync(1000);
        expect(listModels).not.toHaveBeenCalled();
      });

      it('stays quiet when the silent load fails', async () => {
        listModels.mockRejectedValue(new Error('HTTP 500'));
        el('input_openaiBaseUrl').value = 'https://api.openai.com/v1';
        type('input_openaiApiKey', 'sk');
        await vi.advanceTimersByTimeAsync(600);

        expect(listModels).toHaveBeenCalled();
        expect(el('ai_error').textContent).not.toContain('HTTP 500');
      });
    });

    describe('choosing a provider', () => {
      const choose = async (id) => {
        el('select_aiProvider').value = id;
        handler(el('select_aiProvider'), 'change')();
        await flush();
      };

      it('loads its models once the permission is granted', async () => {
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await choose('openai');

        expect(listModels).toHaveBeenCalledWith(
          'openai',
          'sk',
          'https://api.openai.com/v1',
          20,
        );
        expect(el('ai_error').textContent).toBe('');
      });

      it('says the permission is missing when refused or without a valid URL', async () => {
        chrome.permissions.request.mockResolvedValue(false);
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await choose('openai');
        expect(el('ai_error').textContent).toBe('[i18n:aiPermissionDenied]');
        expect(listModels).not.toHaveBeenCalled();

        chrome.permissions.request.mockClear();
        fill('gemini', { key: 'sk', url: 'not a url' });
        await choose('gemini');
        expect(chrome.permissions.request).not.toHaveBeenCalled();
        expect(el('ai_error').textContent).toBe('[i18n:aiPermissionDenied]');
      });
    });

    describe('test button', () => {
      const result = () => el('ai_test_openai');

      it('sends the typed values and reports success', async () => {
        fill('openai', {
          key: ' sk ',
          url: 'https://api.openai.com/v1',
          model: ' gpt-a ',
        });
        await clickTest('openai');

        expect(testProvider).toHaveBeenCalledWith('openai', {
          apiKey: 'sk',
          model: 'gpt-a',
          baseUrl: 'https://api.openai.com/v1',
          timeoutSeconds: 20,
        });
        expect(result().textContent).toBe('[i18n:aiTestOk]');
        expect(result().classList.toggle).toHaveBeenCalledWith('text-success', true);
        expect(result().classList.toggle).toHaveBeenCalledWith('text-error', false);
      });

      it.each([
        [401, 'aiTestAuth'],
        [403, 'aiTestAuth'],
        [404, 'aiTestModel'],
        [429, 'aiTestLimit'],
      ])('explains HTTP %i as %s', async (status, reason) => {
        testProvider.mockRejectedValue(Object.assign(new Error('x'), { status }));
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await clickTest('openai');

        expect(result().textContent).toBe(`[i18n:aiTestFailed]: [i18n:${reason}]`);
        expect(result().classList.toggle).toHaveBeenCalledWith('text-error', true);
      });

      it('shows the message of any other failure', async () => {
        testProvider.mockRejectedValue(new Error('network down'));
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await clickTest('openai');

        expect(result().textContent).toBe('[i18n:aiTestFailed]: network down');
      });

      it('does not test when the host permission is refused', async () => {
        chrome.permissions.request.mockResolvedValue(false);
        fill('openai', { key: 'sk', url: 'https://api.openai.com/v1' });
        await clickTest('openai');

        expect(testProvider).not.toHaveBeenCalled();
        expect(result().textContent).toBe('[i18n:aiPermissionDenied]');
      });

      it.each([
        ['plain http to a remote host', 'http://api.example.com/v1'],
        ['another protocol', 'ftp://api.example.com'],
        ['no URL at all', 'not a url'],
      ])('refuses %s without asking for a permission', async (_label, url) => {
        fill('openai', { key: 'sk', url });
        await clickTest('openai');

        expect(chrome.permissions.request).not.toHaveBeenCalled();
        expect(testProvider).not.toHaveBeenCalled();
        expect(result().textContent).toBe('[i18n:aiTestFailed]');
        expect(result().classList.toggle).toHaveBeenCalledWith('text-error', true);
      });

      it.each([
        ['http://localhost:11434/v1', 'http://localhost/*'],
        ['http://127.0.0.1:8080/v1', 'http://127.0.0.1/*'],
      ])('allows http for a local server and drops the port: %s', async (url, origin) => {
        fill('ollama', { url });
        await clickTest('ollama');

        expect(chrome.permissions.request).toHaveBeenCalledWith({ origins: [origin] });
        expect(testProvider).toHaveBeenCalled();
      });
    });
  });

  describe('Network timeout input', () => {
    beforeEach(async () => {
      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([
        { item: 'input_networkTimeout', value: 5000 },
      ]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
    });

    it('should set initial value from stored data', async () => {
      expect(mockElements.input_networkTimeout.value).toBe(5000);
    });

    it('should store value on input change', async () => {
      // Get the input handler
      const inputHandler =
        mockElements.input_networkTimeout.addEventListener.mock.calls[0][1];

      // Simulate input change
      mockElements.input_networkTimeout.value = '45';
      inputHandler();

      // Verify data is stored as integer
      expect(store_data).toHaveBeenCalledWith('options', {
        input_networkTimeout: 45,
      });
    });

    it.each([
      ['10000', 120], // capped: a typo must not hang requests for hours
      ['-5', 1], // negative would make every request abort at once
      ['0', 1],
      ['7.9', 7],
    ])('should clamp %s to %i', (typed, stored) => {
      const inputHandler =
        mockElements.input_networkTimeout.addEventListener.mock.calls[0][1];

      mockElements.input_networkTimeout.value = typed;
      inputHandler();

      expect(store_data).toHaveBeenCalledWith('options', {
        input_networkTimeout: stored,
      });
    });

    it.each(['', 'abc'])('should not store %j (NaN)', (typed) => {
      const inputHandler =
        mockElements.input_networkTimeout.addEventListener.mock.calls[0][1];

      mockElements.input_networkTimeout.value = typed;
      inputHandler();

      expect(store_data).not.toHaveBeenCalled();
    });

    it('should show the effective value when the field is left', () => {
      const changeHandler =
        mockElements.input_networkTimeout.addEventListener.mock.calls.find(
          ([event]) => event === 'change',
        )[1];

      mockElements.input_networkTimeout.value = '';
      changeHandler();
      expect(mockElements.input_networkTimeout.value).toBe('10');

      mockElements.input_networkTimeout.value = '999';
      changeHandler();
      expect(mockElements.input_networkTimeout.value).toBe('120');
    });
  });

  describe('when the folder list cannot be loaded', () => {
    it('still saves zen keywords and folders', async () => {
      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockRejectedValue(new Error('offline'));
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();

      // These were registered after the folder request, so a failing server
      // meant zen settings silently stopped being saved.
      const tagify = new Tagify();
      expect(tagify.on).toHaveBeenCalledWith('add', expect.any(Function));
      expect(tagify.on).toHaveBeenCalledWith('remove', expect.any(Function));
      expect(mockElements.zen_folders.addEventListener).toHaveBeenCalledWith(
        'change',
        expect.any(Function),
      );
      expect(consoleError).toHaveBeenCalledWith(
        '[options] could not load the folder list:',
        expect.objectContaining({ message: 'offline' }),
      );
      consoleError.mockRestore();
    });
  });

  describe('Options content click handler', () => {
    beforeEach(async () => {
      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
    });

    it('should handle checkbox changes', async () => {
      // Get the click handler
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      // Simulate clicking a checkbox
      clickHandler({ target: mockElements.cbx_enableZen });

      // Verify checkbox state is stored
      expect(store_data).toHaveBeenCalledWith('options', {
        cbx_enableZen: false,
      });
    });

    it('should handle clear all data button', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements.btn_clear_all_data });

      // The button's label is the confirmation question
      expect(window.confirm).toHaveBeenCalledWith('Clear all data?');
      expect(clearData).toHaveBeenCalledWith('all');
      // The form still shows the old values until it is reloaded
      expect(location.reload).toHaveBeenCalled();
    });

    it('should handle reset options button', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements.btn_reset_options });

      expect(window.confirm).toHaveBeenCalled();
      expect(initDefaults).toHaveBeenCalled();
      expect(location.reload).toHaveBeenCalled();
    });

    it('should handle forget credentials button', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements.btn_forget_credentials });

      expect(window.confirm).toHaveBeenCalled();
      expect(clearData).toHaveBeenCalledWith('credentials');
    });

    it.each([
      ['btn_clear_all_data', () => clearData],
      ['btn_reset_options', () => initDefaults],
      ['btn_forget_credentials', () => clearData],
    ])('should do nothing when %s is not confirmed', async (id, spy) => {
      window.confirm.mockReturnValue(false);
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements[id] });

      expect(spy()).not.toHaveBeenCalled();
      expect(location.reload).not.toHaveBeenCalled();
    });

    it('should not ask before clearing the cache', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements.btn_clear_cache });

      expect(window.confirm).not.toHaveBeenCalled();
    });

    it('should report a failing action instead of dropping the rejection', async () => {
      clearData.mockRejectedValueOnce(new Error('db locked'));
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements.btn_clear_all_data });

      expect(window.alert).toHaveBeenCalledWith(
        expect.stringContaining('db locked'),
      );
      // Nothing was cleared, so the page must not pretend it was
      expect(location.reload).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it('should handle clear cache button', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      await clickHandler({ target: mockElements.btn_clear_cache });

      expect(clearData).toHaveBeenCalledWith('cache');
    });

    it('should open options display window', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      clickHandler({ target: mockElements.btn_show_options });

      expect(window.open).toHaveBeenCalledWith(
        'displayJson.html?type=options',
        'Options',
        'popup',
      );
    });

    it('should open cache display window', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      clickHandler({ target: mockElements.btn_show_cache });

      expect(window.open).toHaveBeenCalledWith(
        'displayJson.html?type=cache',
        'Options',
        'popup',
      );
    });

    it('should not handle non-button clicks', async () => {
      const clickHandler =
        mockElements.content.addEventListener.mock.calls[0][1];

      // Click on a non-interactive element
      clickHandler({ target: { type: 'text', id: 'some_text' } });

      // Should not call any storage functions
      expect(store_data).not.toHaveBeenCalled();
      expect(clearData).not.toHaveBeenCalled();
    });
  });

  describe('setOptions function', () => {
    beforeEach(async () => {
      // Reset and set up fresh mocks
      vi.resetModules();
      Tagify.mockImplementation(function () {
        return {
          on: vi.fn(),
          addTags: vi.fn(),
          value: [],
        };
      });

      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();
    });

    it('should set checkbox values from stored data', async () => {
      // Reset and re-import with specific data
      vi.resetModules();
      Tagify.mockImplementation(function () {
        return {
          on: vi.fn(),
          addTags: vi.fn(),
          value: [],
        };
      });

      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([
        { item: 'cbx_enableZen', value: true },
        { item: 'cbx_autoTags', value: false },
      ]);
      getOption.mockResolvedValue(true);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();

      expect(mockElements.cbx_enableZen.checked).toBe(true);
      expect(mockElements.cbx_autoTags.checked).toBe(false);
    });

    it('should set input values from stored data', async () => {
      vi.resetModules();
      Tagify.mockImplementation(function () {
        return {
          on: vi.fn(),
          addTags: vi.fn(),
          value: [],
        };
      });

      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([
        { item: 'input_networkTimeout', value: 8000 },
      ]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();

      expect(mockElements.input_networkTimeout.value).toBe(8000);
    });
  });

  describe('Error handling', () => {
    it('should handle undefined stored values in setOptions', async () => {
      vi.resetModules();
      Tagify.mockImplementation(function () {
        return {
          on: vi.fn(),
          addTags: vi.fn(),
          value: [],
        };
      });

      load_data.mockResolvedValue(undefined);
      load_data_all.mockResolvedValue([
        { item: 'cbx_enableZen', value: undefined },
        { item: 'input_networkTimeout', value: undefined },
      ]);
      getOption.mockResolvedValue(false);
      getFolders.mockResolvedValue('<option value="1">Folder 1</option>');

      await import('../../src/options/options.js');
      await mockDocument.onreadystatechange();

      // Should not throw, values should be set to undefined
      expect(mockElements.cbx_enableZen.checked).toBe(undefined);
    });
  });
});
