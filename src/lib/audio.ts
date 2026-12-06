export const GEMINI_VOICE_POOL = [
  'Kore',
  'Charon',
  'Aoede',
  'Puck',
  'Zephyr',
  'Fenrir',
  'Leda',
  'Orus',
] as const;

export function assignVoicesToSpeakers(
  speakers: string[],
  primaryVoice = 'Kore'
): Record<string, string> {
  const uniqueSpeakers: string[] = [];
  for (const raw of speakers) {
    const clean = raw.trim() || 'Speaker';
    if (!uniqueSpeakers.includes(clean)) {
      uniqueSpeakers.push(clean);
    }
  }

  const normalizedPrimary = primaryVoice.trim() || GEMINI_VOICE_POOL[0];
  const orderedPool = [
    normalizedPrimary,
    ...GEMINI_VOICE_POOL.filter((v) => v !== normalizedPrimary),
  ];

  const assigned: Record<string, string> = {};
  uniqueSpeakers.forEach((speaker, idx) => {
    assigned[speaker] = orderedPool[idx % orderedPool.length];
  });
  return assigned;
}

interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcmBytes: Uint8Array;
}

function parseWavDataUrl(dataUrlOrBase64: string): ParsedWav {
  const bytes = base64ToBytes(dataUrlOrBase64);
  if (!hasRiffHeader(bytes)) {
    return {
      sampleRate: 24000,
      numChannels: 1,
      bitsPerSample: 16,
      pcmBytes: bytes,
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let pcmBytes: Uint8Array = bytes.subarray(44);

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    const dataEnd = Math.min(bytes.length, dataStart + chunkSize);

    if (chunkId === 'fmt ' && chunkSize >= 16 && dataStart + 16 <= bytes.length) {
      numChannels = view.getUint16(dataStart + 2, true) || 1;
      sampleRate = view.getUint32(dataStart + 4, true) || 24000;
      bitsPerSample = view.getUint16(dataStart + 14, true) || 16;
    } else if (chunkId === 'data') {
      pcmBytes = bytes.subarray(dataStart, dataEnd);
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    offset = dataStart + paddedSize;
  }

  return { sampleRate, numChannels, bitsPerSample, pcmBytes };
}

function encodeWavDataUrl(
  pcmBytes: Uint8Array,
  sampleRate: number,
  numChannels: number,
  bitsPerSample = 16
): string {
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmBytes.length;

  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const outBytes = new Uint8Array(wavBuffer);
  outBytes.set(pcmBytes, 44);

  return `data:audio/wav;base64,${bytesToBase64(outBytes)}`;
}

/**
 * Concatenates multiple WAV data URLs with a clean silence gap between clips
 * into a single RIFF/WAVE data URL.
 */
export function concatWavDataUrls(
  wavDataUrls: string[],
  silenceMs = 350
): string {
  if (wavDataUrls.length === 0) {
    return encodeWavDataUrl(new Uint8Array(0), 24000, 1, 16);
  }
  if (wavDataUrls.length === 1) {
    const single = parseWavDataUrl(wavDataUrls[0]);
    return encodeWavDataUrl(
      single.pcmBytes,
      single.sampleRate,
      single.numChannels,
      single.bitsPerSample
    );
  }

  const parsed = wavDataUrls.map(parseWavDataUrl);
  const { sampleRate, numChannels, bitsPerSample } = parsed[0];
  const blockAlign = Math.max(1, (numChannels * bitsPerSample) / 8);
  const silenceFrames = Math.max(0, Math.round((sampleRate * silenceMs) / 1000));
  const silenceBytes = silenceFrames * blockAlign;

  let totalLength = 0;
  parsed.forEach((clip, idx) => {
    totalLength += clip.pcmBytes.length;
    if (idx < parsed.length - 1) {
      totalLength += silenceBytes;
    }
  });

  const combined = new Uint8Array(totalLength);
  let cursor = 0;
  parsed.forEach((clip, idx) => {
    combined.set(clip.pcmBytes, cursor);
    cursor += clip.pcmBytes.length;
    if (idx < parsed.length - 1) {
      cursor += silenceBytes;
    }
  });

  return encodeWavDataUrl(combined, sampleRate, numChannels, bitsPerSample);
}

let activeAudioElement: HTMLAudioElement | null = null;

export function stopActiveAudio(): void {
  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeAudioElement = null;
  }
  stopNativeSpeech();
}

export function playWavDataUrl(dataUrl: string, rate = 1.0): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof Audio === 'undefined') {
      resolve();
      return;
    }
    stopActiveAudio();
    const audio = new Audio(dataUrl);
    audio.playbackRate = rate;
    activeAudioElement = audio;

    const cleanup = () => {
      if (activeAudioElement === audio) {
        activeAudioElement = null;
      }
    };

    audio.onended = () => {
      cleanup();
      resolve();
    };
    audio.onerror = () => {
      cleanup();
      reject(new Error('Failed to play WAV audio'));
    };

    void audio.play().catch((err) => {
      cleanup();
      reject(err instanceof Error ? err : new Error('Audio playback blocked'));
    });
  });
}

/**
 * Decodes base64 to Uint8Array using standard Web APIs (supported in browsers and Node 20+).
 */
function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/^data:[^;]+;base64,/, '').trim();
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function hasRiffHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  );
}

/**
 * Gemini TTS (`gemini-2.5-flash-preview-tts`) returns headerless raw 16-bit signed
 * little-endian mono PCM at 24,000 Hz. iOS Safari `<audio>` requires a valid
 * 44-byte RIFF/WAVE header around that PCM payload.
 */
export function pcm16Base64ToWavDataUrl(
  base64Pcm: string,
  sampleRate = 24000,
  numChannels = 1
): string {
  const pcmBytes = base64ToBytes(base64Pcm);
  if (hasRiffHeader(pcmBytes)) {
    return `data:audio/wav;base64,${bytesToBase64(pcmBytes)}`;
  }

  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmBytes.length;

  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  // "RIFF" chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  // "fmt " subchunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM audio format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // "data" subchunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const outBytes = new Uint8Array(wavBuffer);
  outBytes.set(pcmBytes, 44);

  return `data:audio/wav;base64,${bytesToBase64(outBytes)}`;
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function stopNativeSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakJapaneseNative(text: string, rate = 0.95): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = rate;
    utterance.pitch = 1.0;

    const voices = synth.getVoices();
    const jaVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('ja')
    );
    const preferred =
      jaVoices.find((v) => /kyoko|otoya|o-ren|siri|enhanced/i.test(v.name)) ||
      jaVoices[0];
    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();

    try {
      synth.speak(utterance);
    } catch {
      resolve();
    }
  });
}
