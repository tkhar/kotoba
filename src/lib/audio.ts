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
