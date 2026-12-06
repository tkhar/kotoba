import { describe, expect, it } from 'vitest';
import {
  assignVoicesToSpeakers,
  concatWavDataUrls,
  pcm16Base64ToWavDataUrl,
} from '../lib/audio';

function toBase64(bytes: number[]): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromWavDataUrl(url: string): Uint8Array {
  const b64 = url.replace('data:audio/wav;base64,', '');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function asciiAt(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.slice(start, start + len));
}

describe('audio PCM to WAV wrapper', () => {
  it('wraps headerless 24kHz mono PCM16 base64 into a valid RIFF/WAVE data URL', () => {
    const rawPcm = toBase64([0, 0, 1, 0, 255, 127, 0, 128]);
    const wavUrl = pcm16Base64ToWavDataUrl(rawPcm, 24000, 1);

    expect(wavUrl.startsWith('data:audio/wav;base64,')).toBe(true);
    const wavBytes = fromWavDataUrl(wavUrl);
    const view = new DataView(wavBytes.buffer);

    expect(wavBytes.length).toBe(44 + 8);
    expect(asciiAt(wavBytes, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 8);
    expect(asciiAt(wavBytes, 8, 4)).toBe('WAVE');
    expect(asciiAt(wavBytes, 12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(24000); // sampleRate
    expect(view.getUint16(34, true)).toBe(16); // bitsPerSample
    expect(asciiAt(wavBytes, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(8);
  });

  it('does not double-wrap payloads that already begin with a RIFF/WAVE header', () => {
    const rawPcm = toBase64([10, 20, 30, 40]);
    const first = pcm16Base64ToWavDataUrl(rawPcm, 24000, 1);
    const second = pcm16Base64ToWavDataUrl(first, 24000, 1);
    expect(second).toBe(first);
  });

  it('assigns distinct Gemini voices for 2, 3, and 4 speakers starting from primaryVoice', () => {
    const map2 = assignVoicesToSpeakers(['Yamada', 'Kawaguchi', 'Yamada'], 'Aoede');
    expect(map2['Yamada']).toBe('Aoede');
    expect(map2['Kawaguchi']).not.toBe('Aoede');

    const map4 = assignVoicesToSpeakers(['A', 'B', 'C', 'D'], 'Kore');
    expect(new Set(Object.values(map4)).size).toBe(4);
    expect(map4['A']).toBe('Kore');
  });

  it('concatenates multiple WAV data URLs with silence gap into one valid RIFF/WAVE file', () => {
    const wav1 = pcm16Base64ToWavDataUrl(toBase64([1, 0, 2, 0]), 24000, 1); // 4 PCM bytes
    const wav2 = pcm16Base64ToWavDataUrl(toBase64([3, 0, 4, 0, 5, 0]), 24000, 1); // 6 PCM bytes

    const combined = concatWavDataUrls([wav1, wav2], 100); // 100ms at 24kHz mono 16-bit = 4800 bytes
    const bytes = fromWavDataUrl(combined);
    const view = new DataView(bytes.buffer);

    expect(asciiAt(bytes, 0, 4)).toBe('RIFF');
    expect(asciiAt(bytes, 8, 4)).toBe('WAVE');
    expect(asciiAt(bytes, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(4 + 4800 + 6);
    expect(bytes.length).toBe(44 + 4 + 4800 + 6);
  });
});
