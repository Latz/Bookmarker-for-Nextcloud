// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AI_PROVIDERS } from '../../src/lib/aiProviders.js';
import {
  renderAiPanel,
  setModelOptions,
  showAiProvider,
} from '../../src/options/aiPanel.js';

describe('aiPanel', () => {
  let select;
  let panels;
  beforeEach(() => {
    globalThis.chrome = { i18n: { getMessage: vi.fn((key) => key) } };
    document.body.innerHTML = '<select id="s"></select><div id="p"></div>';
    select = document.getElementById('s');
    panels = document.getElementById('p');
    renderAiPanel(select, panels);
  });

  it('offers "off" plus every provider to choose from', () => {
    expect([...select.options].map((o) => o.value)).toEqual([
      'off',
      ...AI_PROVIDERS.map((p) => p.id),
    ]);
  });

  it('renders one panel per provider and no provider buttons', () => {
    expect(panels.children).toHaveLength(AI_PROVIDERS.length);
    expect(document.querySelectorAll('button[data-provider]')).toHaveLength(0);
  });

  it('creates the key, model and base URL fields of every provider', () => {
    for (const p of AI_PROVIDERS) {
      for (const field of ['ApiKey', 'Model', 'BaseUrl']) {
        expect(document.getElementById(`input_${p.id}${field}`)).not.toBeNull();
      }
      expect(document.getElementById(`btn_${p.id}Models`)).not.toBeNull();
      expect(document.getElementById(`btn_${p.id}Test`)).not.toBeNull();
      expect(document.getElementById(`ai_test_${p.id}`)).not.toBeNull();
      expect(document.getElementById(`ai_usage_${p.id}`)).not.toBeNull();
      expect(document.getElementById(`models_${p.id}`) !== null).toBe(
        !!p.freeModel,
      );
    }
  });

  it('shows only the panel of the chosen provider', () => {
    showAiProvider(panels, 'gemini');
    const visible = [...panels.children].filter(
      (p) => !p.classList.contains('hidden'),
    );
    expect(visible.map((p) => p.id)).toEqual(['ai_panel_gemini']);

    showAiProvider(panels, 'claude');
    expect(
      [...panels.children].filter((p) => !p.classList.contains('hidden')),
    ).toHaveLength(1);
  });

  it('shows no panel for "off"', () => {
    showAiProvider(panels, 'gemini');
    showAiProvider(panels, 'off');
    expect(
      [...panels.children].every((p) => p.classList.contains('hidden')),
    ).toBe(true);
  });

  it('toggles the API key between hidden and visible with the eye button', () => {
    const input = document.getElementById('input_claudeApiKey');
    const button = input.parentElement.querySelector('.ai-eye');
    expect(input.type).toBe('password');
    button.click();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('aiHideKey');
    expect(
      button.querySelector('.ai-eye-slash').classList.contains('hidden'),
    ).toBe(false);
    button.click();
    expect(input.type).toBe('password');
    expect(button.getAttribute('aria-label')).toBe('aiShowKey');
  });

  it('hides visible keys again when a provider card is selected', () => {
    const input = document.getElementById('input_claudeApiKey');
    input.parentElement.querySelector('.ai-eye').click();
    showAiProvider(panels, 'openai');
    expect(input.type).toBe('password');
  });

  it('marks the key of a provider that works without one as optional in its placeholder', () => {
    expect(document.getElementById('input_customApiKey').placeholder).toBe(
      'aiKeyOptional',
    );
    expect(document.getElementById('input_claudeApiKey').placeholder).toBe('');
  });

  it('has no eye button for the hidden key field of Ollama', () => {
    const input = document.getElementById('input_ollamaApiKey');
    expect(input.type).toBe('hidden');
    expect(input.parentElement.querySelector('.ai-eye')).toBeNull();
  });

  it('uses a dropdown with the default model for regular providers', () => {
    const field = document.getElementById('input_openaiModel');
    expect(field.tagName).toBe('SELECT');
    expect(field.value).toBe('gpt-6-luna');
  });

  it('keeps the current model selectable when a list is loaded', () => {
    const field = document.getElementById('input_openaiModel');
    setModelOptions(field, [
      { id: 'gpt-4.1', label: 'gpt-4.1' },
      { id: 'o3-mini', label: 'o3-mini' },
    ]);
    expect([...field.options].map((o) => o.value)).toEqual([
      'gpt-6-luna',
      'gpt-4.1',
      'o3-mini',
    ]);
    setModelOptions(field, [{ id: 'gpt-4.1', label: 'gpt-4.1' }], 'gpt-4.1');
    expect(field.value).toBe('gpt-4.1');
    expect(field.options).toHaveLength(1);
  });

  it('marks the current model once a loaded list does not contain it', () => {
    const field = document.getElementById('input_openaiModel');
    const labels = () => [...field.options].map((o) => o.textContent);

    setModelOptions(field, [], 'gpt-5-mini'); // list not loaded yet
    expect(labels()).toEqual(['gpt-5-mini']);

    setModelOptions(field, [{ id: 'gpt-6-luna', label: 'gpt-6-luna' }]);
    expect(labels()).toEqual(['gpt-5-mini (aiModelNotListed)', 'gpt-6-luna']);
    expect([...field.options].map((o) => o.dataset.unlisted)).toEqual([
      'true',
      undefined,
    ]);
    expect(field.value).toBe('gpt-5-mini');

    setModelOptions(field, [{ id: 'gpt-5-mini', label: 'gpt-5-mini' }]);
    expect(labels()).toEqual(['gpt-5-mini']);
  });

  describe('colours for the cheap models', () => {
    const ids = (...list) => list.map((id) => ({ id, label: id }));
    const tierOf = (field, id) =>
      [...field.options].find((o) => o.value === id).dataset.tier;

    it('marks the cheapest family 1 (green) and the next 2 (yellow), others nothing', () => {
      const field = document.getElementById('input_openaiModel');
      setModelOptions(
        field,
        ids('gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-4.1-nano'),
        'gpt-5',
      );

      expect(tierOf(field, 'gpt-5-nano')).toBe('1');
      expect(tierOf(field, 'gpt-4.1-nano')).toBe('1');
      expect(tierOf(field, 'gpt-5-mini')).toBe('2');
      expect(tierOf(field, 'gpt-5')).toBeUndefined();
    });

    it('copies the tier of the selected model onto the closed dropdown, also after a change', () => {
      const field = document.getElementById('input_claudeModel');
      setModelOptions(
        field,
        ids('claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-4-5'),
        'claude-haiku-4-5',
      );
      expect(field.dataset.tier).toBe('1');

      field.value = 'claude-sonnet-5-5';
      field.dispatchEvent(new Event('change'));
      expect(field.dataset.tier).toBe('2');

      field.value = 'claude-opus-5-5';
      field.dispatchEvent(new Event('change'));
      expect(field.dataset.tier).toBeUndefined();
    });

    it('colours the stored model too when it is not in the loaded list', () => {
      const field = document.getElementById('input_geminiModel');
      setModelOptions(field, [], 'gemini-2.5-flash-lite');
      expect(field.options[0].dataset.tier).toBe('1');
      expect(field.dataset.tier).toBe('1');
    });

    it('colours nothing in the suggestions of text-input providers', () => {
      const field = document.getElementById('input_ollamaModel');
      setModelOptions(field, ids('llama3-mini', 'qwen-nano'));
      expect(
        document.querySelectorAll('#models_ollama [data-tier]'),
      ).toHaveLength(0);
    });
  });

  it('uses a text input with suggestions for Ollama and custom servers', () => {
    const field = document.getElementById('input_ollamaModel');
    expect(field.tagName).toBe('INPUT');
    setModelOptions(field, [{ id: 'llama3', label: 'llama3' }]);
    expect(document.getElementById('models_ollama').children).toHaveLength(1);
  });
});
