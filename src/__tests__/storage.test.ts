import { describe, expect, it } from 'vitest';
import { createInitialDatabaseState } from '../data/starterContent';
import { createBackupPayload, parseBackupPayload } from '../db/storage';

describe('JSON backup export & restore', () => {
  it('strips large audioWavDataUrl blobs and API key by default, and restores cleanly', () => {
    const state = createInitialDatabaseState(1000);
    const todayKey = Object.keys(state.dailyListenings)[0];
    state.settings.geminiApiKey = 'secret-test-key';
    state.dailyListenings[todayKey] = {
      ...state.dailyListenings[todayKey],
      audioWavDataUrl: 'data:audio/wav;base64,AAAA',
      audioSource: 'gemini-tts',
    };

    const json = createBackupPayload(state, false);
    expect(json).not.toContain('secret-test-key');
    expect(json).not.toContain('data:audio/wav;base64,AAAA');

    const restored = parseBackupPayload(json, 'existing-local-key');
    expect(restored.words.length).toBe(state.words.length);
    expect(restored.kanji.length).toBe(state.kanji.length);
    expect(restored.settings.geminiApiKey).toBe('existing-local-key');
    expect(restored.dailyListenings[todayKey].audioSource).toBe('ios-speech');
  });

  it('rejects invalid backup JSON structures', () => {
    expect(() => parseBackupPayload('{"hello":"world"}')).toThrow();
  });
});
