import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialDatabaseState } from '../data/starterContent';
import { createBackupPayload, parseBackupPayload } from '../db/storage';
import {
  DEFAULT_TEXT_MODEL,
  DEFAULT_TTS_MODEL,
  resetGeminiModelCaches,
  verifyGeminiApiKey,
} from '../services/gemini';

describe('Gemini model migration & live auto-discovery', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetGeminiModelCaches();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('migrates retired gemini-2.5-* models to current defaults on state hydration', () => {
    const state = createInitialDatabaseState(1000);
    state.settings.textModel = 'models/gemini-2.5-flash';
    state.settings.ttsModel = 'gemini-2.5-flash-preview-tts';

    const backupJson = createBackupPayload(state, false);
    const restored = parseBackupPayload(backupJson);

    expect(restored.settings.textModel).toBe(DEFAULT_TEXT_MODEL);
    expect(restored.settings.ttsModel).toBe(DEFAULT_TTS_MODEL);
  });

  it('self-heals via live model discovery when an endpoint rejects a model as no longer available', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1beta/models?')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-2.5-flash',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-3.6-flash',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-3.8-flash',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-3.8-flash-tts',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/models/gemini-3.6-flash:generateContent')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 404,
              message:
                'models/gemini-3.6-flash is no longer available to new users.',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/models/gemini-3.8-flash:generateContent')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"ok": true, "greeting": "こんにちは"}' }],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ error: { message: 'Unexpected URL' } }), {
        status: 500,
      });
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await verifyGeminiApiKey('AIza-test-key', 'gemini-3.6-flash');
    expect(result.verifiedTextModel).toBe('gemini-3.8-flash');
    expect(result.verifiedTtsModel).toBe('gemini-3.8-flash-tts');
    expect(result.textModels).not.toContain('gemini-2.5-flash');
    expect(result.textModels).toContain('gemini-3.8-flash');
  });
});
