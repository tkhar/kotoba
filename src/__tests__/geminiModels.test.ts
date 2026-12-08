import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialDatabaseState } from '../data/starterContent';
import { createBackupPayload, parseBackupPayload } from '../db/storage';
import {
  DEFAULT_TEXT_MODEL,
  DEFAULT_TTS_MODEL,
  resetGeminiModelCaches,
  setGeminiRetryDelayMs,
  synthesizeDialogueSpeech,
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

  it('uses multiSpeakerVoiceConfig with 2 distinct voices for 2-speaker dialogues', async () => {
    const capturedBodies: Array<Record<string, unknown>> = [];
    const samplePcmBase64 = btoa(String.fromCharCode(1, 0, 2, 0));

    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body) {
        capturedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { data: samplePcmBase64 } }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const result = await synthesizeDialogueSpeech(
      'AIza-test',
      'gemini-3.8-flash-tts',
      'Kore',
      [
        { speaker: 'Yamada', japanese: 'こんにちは。', reading: 'こんにちは。', english: 'Hi.' },
        { speaker: 'Kawaguchi', japanese: '元気ですか。', reading: 'げんきですか。', english: 'How are you?' },
      ]
    );

    expect(capturedBodies).toHaveLength(1);
    const genCfg = capturedBodies[0].generationConfig as {
      speechConfig?: {
        multiSpeakerVoiceConfig?: {
          speakerVoiceConfigs?: Array<{
            speaker: string;
            voiceConfig: { prebuiltVoiceConfig: { voiceName: string } };
          }>;
        };
      };
    };
    const configs = genCfg.speechConfig?.multiSpeakerVoiceConfig?.speakerVoiceConfigs ?? [];
    expect(configs).toHaveLength(2);
    expect(configs[0].speaker).toBe('Yamada');
    expect(configs[1].speaker).toBe('Kawaguchi');
    expect(configs[0].voiceConfig.prebuiltVoiceConfig.voiceName).not.toBe(
      configs[1].voiceConfig.prebuiltVoiceConfig.voiceName
    );
    expect(result.audioWavDataUrl.startsWith('data:audio/wav;base64,')).toBe(true);
    expect(result.speakerVoices['Yamada']).toBe('Kore');
    expect(result.speakerVoices['Kawaguchi']).not.toBe('Kore');
  });

  it('synthesizes each line with its speaker voice and stitches WAV audio for 3-speaker dialogues', async () => {
    const requestedVoices: string[] = [];
    const samplePcmBase64 = btoa(String.fromCharCode(1, 0, 2, 0));

    globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as {
        generationConfig?: {
          speechConfig?: {
            voiceConfig?: { prebuiltVoiceConfig?: { voiceName?: string } };
          };
        };
      };
      const voiceName =
        parsed.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName;
      if (voiceName) requestedVoices.push(voiceName);

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ inlineData: { data: samplePcmBase64 } }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const result = await synthesizeDialogueSpeech(
      'AIza-test',
      'gemini-3.8-flash-tts',
      'Kore',
      [
        { speaker: 'A', japanese: 'おはよう。', reading: 'おはよう。', english: 'Morning.' },
        { speaker: 'B', japanese: 'おはよう！', reading: 'おはよう！', english: 'Morning!' },
        { speaker: 'C', japanese: '行こう。', reading: 'いこう。', english: 'Let’s go.' },
      ]
    );

    expect(requestedVoices).toHaveLength(3);
    expect(new Set(requestedVoices).size).toBe(3);
    expect(Object.keys(result.speakerVoices)).toEqual(['A', 'B', 'C']);
    expect(result.audioWavDataUrl.startsWith('data:audio/wav;base64,')).toBe(true);
  });

  it('retries and fails over to another live model when primary returns 503 busy without retiring it', async () => {
    setGeminiRetryDelayMs(0);
    let flash38Calls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1beta/models?')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-3.8-flash',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-3.6-flash',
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

      if (url.includes('/models/gemini-3.8-flash:generateContent')) {
        flash38Calls += 1;
        return new Response(
          JSON.stringify({
            error: {
              code: 503,
              status: 'UNAVAILABLE',
              message:
                'This model is currently experiencing high demand. Spikes in demand are usually temporary.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/models/gemini-3.6-flash:generateContent')) {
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

      return new Response(JSON.stringify({ error: { message: 'Unexpected' } }), {
        status: 500,
      });
    }) as unknown as typeof fetch;

    const result = await verifyGeminiApiKey('AIza-test-key', 'gemini-3.8-flash');
    // Tried primary twice (initial + 1 retry), then failed over to 3.6-flash
    expect(flash38Calls).toBe(2);
    expect(result.verifiedTextModel).toBe('gemini-3.6-flash');

    // Verify 3.8-flash was NOT permanently retired — when it recovers later, it works again
    resetGeminiModelCaches();
    let recovered = false;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/v1beta/models?')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-3.8-flash',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/models/gemini-3.8-flash:generateContent')) {
        recovered = true;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"ok": true}' }] } }],
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as unknown as typeof fetch;

    const res2 = await verifyGeminiApiKey('AIza-test-key', 'gemini-3.8-flash');
    expect(recovered).toBe(true);
    expect(res2.verifiedTextModel).toBe('gemini-3.8-flash');
  });
});
