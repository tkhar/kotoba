import {
  assignVoicesToSpeakers,
  concatWavDataUrls,
  pcm16Base64ToWavDataUrl,
  playWavDataUrl,
  speakJapaneseNative,
} from '../lib/audio';
import { getLocalDateKey, getLocalIsoWeekKey } from '../lib/dateUtils';
import { formatWordForKnownKanji, sanitizeTokensWithKnownKanji } from '../lib/orthography';
import { shuffleQuizItemChoices } from '../lib/quizShuffle';
import { createInitialSRS } from '../lib/srs';
import type {
  AppDatabaseState,
  DailyListeningTask,
  DailyReadingTask,
  GrammarPoint,
  JLPTLevel,
  KanjiItem,
  ListeningLine,
  NameExample,
  PassageToken,
  QuizQuestion,
  WeeklyWritingTask,
  WordItem,
  WritingGrade,
} from '../types';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export const DEFAULT_TEXT_MODEL = 'gemini-3.8-flash';
export const DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts';

export const RETIRED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts',
]);

const TEXT_FALLBACK_PRESETS = [
  DEFAULT_TEXT_MODEL,
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-flash-latest',
];

const TTS_FALLBACK_PRESETS = [DEFAULT_TTS_MODEL, 'gemini-3.8-flash-lite-tts'];

const rejectedModels = new Set<string>();
const workingModelCache: Partial<Record<'text' | 'tts', string>> = {};
let busyRetryDelayMs = 800;

export function setGeminiRetryDelayMs(ms: number): void {
  busyRetryDelayMs = Math.max(0, ms);
}

export function resetGeminiModelCaches(): void {
  rejectedModels.clear();
  delete workingModelCache.text;
  delete workingModelCache.tts;
  busyRetryDelayMs = 800;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeModelId(model: string): string {
  return model.trim().replace(/^models\//i, '');
}

interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

interface GeminiModelsListPayload {
  models?: Array<{
    name?: string;
    supportedGenerationMethods?: string[];
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function parseVersionScore(modelId: string): number {
  const m = modelId.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  const major = Number(m[1] ?? 0);
  const minor = Number(m[2] ?? 0);
  return major * 100 + minor;
}

function scoreTextModel(id: string): number {
  let score = parseVersionScore(id);
  if (/flash/i.test(id) && !/lite/i.test(id)) score += 50;
  else if (/hydrogen|neon/i.test(id)) score += 35;
  else if (/flash-lite|lite/i.test(id)) score += 25;
  else if (/flash-latest/i.test(id)) score += 45;
  if (/exp|experimental/i.test(id)) score -= 20;
  return score;
}

function scoreTtsModel(id: string): number {
  let score = parseVersionScore(id);
  if (!/lite/i.test(id)) score += 30;
  if (/preview/i.test(id)) score -= 5;
  return score;
}

function isModelDeprecationError(status: number, message: string): boolean {
  return (
    (status === 400 || status === 404) &&
    /no longer available|not found|not supported|deprecated|retired/i.test(message)
  );
}

function isTransientBusyError(status: number, message: string): boolean {
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /high demand|overloaded|busy|unavailable|resource exhausted|try again/i.test(
      message
    )
  );
}

export async function discoverGeminiModels(
  apiKey: string
): Promise<{ textModels: string[]; ttsModels: string[] }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Please enter your Gemini API key in Settings first.');
  }

  const url = `${GEMINI_BASE_URL}?pageSize=100&key=${encodeURIComponent(cleanKey)}`;
  const res = await fetch(url);
  const payload = (await res.json().catch(() => ({}))) as GeminiModelsListPayload;

  if (!res.ok) {
    const detail = payload.error?.message || `HTTP ${res.status}`;
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error(`API key rejected: ${detail}`);
    }
    if (res.status === 429) {
      throw new Error(`Rate limit or quota reached: ${detail}`);
    }
    throw new Error(`Gemini API error: ${detail}`);
  }

  const supportedIds = (payload.models ?? [])
    .filter(
      (m) =>
        typeof m.name === 'string' &&
        (!m.supportedGenerationMethods ||
          m.supportedGenerationMethods.includes('generateContent'))
    )
    .map((m) => normalizeModelId(m.name!))
    .filter((id) => id.length > 0 && !RETIRED_GEMINI_MODELS.has(id));

  const ttsModels = Array.from(
    new Set(supportedIds.filter((id) => /tts/i.test(id)))
  ).sort((a, b) => scoreTtsModel(b) - scoreTtsModel(a));

  const nonTextRegex =
    /tts|image|embedding|imagen|veo|lyria|aqa|audio|robotics|computer-use/i;
  const textModels = Array.from(
    new Set(
      supportedIds.filter(
        (id) => /^gemini-/i.test(id) && !nonTextRegex.test(id)
      )
    )
  ).sort((a, b) => scoreTextModel(b) - scoreTextModel(a));

  return { textModels, ttsModels };
}

async function postGenerateContent(
  cleanKey: string,
  model: string,
  body: Record<string, unknown>
): Promise<{ res: Response; payload: GeminiResponsePayload }> {
  const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await res.json().catch(() => ({}))) as GeminiResponsePayload;
  return { res, payload };
}

async function callGeminiEndpoint(
  apiKey: string,
  model: string,
  body: Record<string, unknown>,
  kind: 'text' | 'tts' = 'text'
): Promise<{ payload: GeminiResponsePayload; usedModel: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Please enter your Gemini API key in Settings first.');
  }

  const defaultModel = kind === 'tts' ? DEFAULT_TTS_MODEL : DEFAULT_TEXT_MODEL;
  const requested = normalizeModelId(model) || defaultModel;

  const tried = new Set<string>();
  const tryOrder: string[] = [];

  if (!RETIRED_GEMINI_MODELS.has(requested) && !rejectedModels.has(requested)) {
    tryOrder.push(requested);
  } else if (
    workingModelCache[kind] &&
    !rejectedModels.has(workingModelCache[kind]!)
  ) {
    tryOrder.push(workingModelCache[kind]!);
  }

  let lastError: Error | null = null;
  let needsDiscovery = tryOrder.length === 0;

  // Phase 1: Try initial candidate (with 1 quick retry if transiently busy)
  for (const candidate of tryOrder) {
    tried.add(candidate);
    let { res, payload } = await postGenerateContent(cleanKey, candidate, body);
    if (res.ok) {
      workingModelCache[kind] = candidate;
      return { payload, usedModel: candidate };
    }

    let detail = payload.error?.message || `HTTP ${res.status}`;
    if (isTransientBusyError(res.status, detail)) {
      await sleep(busyRetryDelayMs);
      const retryAttempt = await postGenerateContent(cleanKey, candidate, body);
      res = retryAttempt.res;
      payload = retryAttempt.payload;
      if (res.ok) {
        workingModelCache[kind] = candidate;
        return { payload, usedModel: candidate };
      }
      detail = payload.error?.message || `HTTP ${res.status}`;
      if (isTransientBusyError(res.status, detail)) {
        needsDiscovery = true;
        lastError = new Error(`Gemini model busy (${candidate}): ${detail}`);
        break;
      }
    }

    if (isModelDeprecationError(res.status, detail)) {
      rejectedModels.add(candidate);
      needsDiscovery = true;
      lastError = new Error(`API key or model request rejected: ${detail}`);
      break;
    }

    if (res.status === 400 || res.status === 401 || res.status === 403) {
      throw new Error(`API key or model request rejected: ${detail}`);
    }
    throw new Error(`Gemini API error: ${detail}`);
  }

  // Phase 2: Self-healing fallback via live model discovery (for retired or busy models)
  if (needsDiscovery) {
    let discoveredCandidates: string[] = [];
    try {
      const discovered = await discoverGeminiModels(cleanKey);
      discoveredCandidates =
        kind === 'tts' ? discovered.ttsModels : discovered.textModels;
    } catch {
      // Fall back to static current presets if listing fails
    }

    const fallbacks = [
      ...discoveredCandidates,
      ...(kind === 'tts' ? TTS_FALLBACK_PRESETS : TEXT_FALLBACK_PRESETS),
    ].filter((id, idx, arr) => {
      if (!id || tried.has(id) || rejectedModels.has(id) || RETIRED_GEMINI_MODELS.has(id)) {
        return false;
      }
      return arr.indexOf(id) === idx;
    });

    for (const fallbackModel of fallbacks.slice(0, 4)) {
      tried.add(fallbackModel);
      const { res, payload } = await postGenerateContent(cleanKey, fallbackModel, body);
      if (res.ok) {
        workingModelCache[kind] = fallbackModel;
        return { payload, usedModel: fallbackModel };
      }

      const detail = payload.error?.message || `HTTP ${res.status}`;
      if (isModelDeprecationError(res.status, detail)) {
        rejectedModels.add(fallbackModel);
        lastError = new Error(`API key or model request rejected: ${detail}`);
        continue;
      }
      if (isTransientBusyError(res.status, detail)) {
        lastError = new Error(`Gemini models busy: ${detail}`);
        continue;
      }

      if (res.status === 400 || res.status === 401 || res.status === 403) {
        throw new Error(`API key or model request rejected: ${detail}`);
      }
      throw new Error(`Gemini API error: ${detail}`);
    }
  }

  throw lastError ?? new Error('No working Gemini model found for this API key.');
}

function parseJsonFromGemini<T>(payload: GeminiResponsePayload): T {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const textPart = parts.find((p) => typeof p.text === 'string')?.text ?? '';
  if (!textPart.trim()) {
    throw new Error('Gemini returned an empty response.');
  }

  const stripped = textPart
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(stripped) as T;
}

export async function verifyGeminiApiKey(
  apiKey: string,
  preferredTextModel = DEFAULT_TEXT_MODEL,
  preferredTtsModel = DEFAULT_TTS_MODEL
): Promise<{
  verifiedTextModel: string;
  verifiedTtsModel: string;
  textModels: string[];
  ttsModels: string[];
}> {
  const { textModels, ttsModels } = await discoverGeminiModels(apiKey);

  const normalizedPrefText = normalizeModelId(preferredTextModel);
  const initialTextCandidate =
    normalizedPrefText &&
    !RETIRED_GEMINI_MODELS.has(normalizedPrefText) &&
    (textModels.length === 0 || textModels.includes(normalizedPrefText))
      ? normalizedPrefText
      : textModels[0] ?? DEFAULT_TEXT_MODEL;

  const { payload, usedModel } = await callGeminiEndpoint(
    apiKey,
    initialTextCandidate,
    {
      contents: [
        {
          parts: [{ text: 'Respond with JSON: {"ok": true, "greeting": "こんにちは"}' }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0,
      },
    },
    'text'
  );

  const parsed = parseJsonFromGemini<{ ok?: boolean }>(payload);
  if (!parsed.ok) {
    throw new Error('Unexpected verification response from Gemini.');
  }

  const normalizedPrefTts = normalizeModelId(preferredTtsModel);
  const verifiedTtsModel =
    normalizedPrefTts &&
    !RETIRED_GEMINI_MODELS.has(normalizedPrefTts) &&
    (ttsModels.length === 0 || ttsModels.includes(normalizedPrefTts))
      ? normalizedPrefTts
      : ttsModels[0] ?? DEFAULT_TTS_MODEL;

  return {
    verifiedTextModel: usedModel,
    verifiedTtsModel,
    textModels,
    ttsModels,
  };
}

export async function synthesizeGeminiSpeech(
  apiKey: string,
  ttsModel: string,
  ttsVoice: string,
  text: string
): Promise<string> {
  const { payload } = await callGeminiEndpoint(
    apiKey,
    ttsModel || DEFAULT_TTS_MODEL,
    {
      contents: [
        {
          parts: [{ text }],
        },
      ],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: ttsVoice || 'Kore',
            },
          },
        },
      },
    },
    'tts'
  );

  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const audioPart = parts.find((p) => p.inlineData?.data);
  const rawBase64 = audioPart?.inlineData?.data;

  if (!rawBase64) {
    throw new Error('Gemini TTS did not return audio bytes.');
  }

  return pcm16Base64ToWavDataUrl(rawBase64, 24000, 1);
}

const ttsSnippetCache = new Map<string, string>();
const MAX_TTS_SNIPPET_CACHE = 80;

function extractInlineAudioDataUrl(payload: GeminiResponsePayload): string | null {
  const parts = payload.candidates?.[0]?.content?.parts ?? [];
  const audioPart = parts.find((p) => p.inlineData?.data);
  const rawBase64 = audioPart?.inlineData?.data;
  if (!rawBase64) return null;
  return pcm16Base64ToWavDataUrl(rawBase64, 24000, 1);
}

/**
 * Synthesizes a dialogue with a distinct Gemini voice per unique speaker.
 * - 1 speaker: single TTS call
 * - 2 speakers: tries native `multiSpeakerVoiceConfig` in 1 call (with format fallback),
 *   then falls back to per-line synthesis + WAV concatenation.
 * - 3+ speakers: synthesizes each line with its assigned voice and stitches WAV buffers.
 */
export async function synthesizeDialogueSpeech(
  apiKey: string,
  ttsModel: string,
  primaryVoice: string,
  lines: ListeningLine[]
): Promise<{ audioWavDataUrl: string; speakerVoices: Record<string, string> }> {
  if (lines.length === 0) {
    throw new Error('Listening script has no lines to synthesize.');
  }

  const normalizedSpeakers = lines.map((l) => l.speaker?.trim() || 'Narrator');
  const speakerVoices = assignVoicesToSpeakers(normalizedSpeakers, primaryVoice);
  const uniqueSpeakers = Object.keys(speakerVoices);

  if (uniqueSpeakers.length <= 1) {
    const onlySpeaker = uniqueSpeakers[0] ?? 'Narrator';
    const text = lines.map((l) => l.japanese).join('\n\n');
    const audioWavDataUrl = await synthesizeGeminiSpeech(
      apiKey,
      ttsModel,
      speakerVoices[onlySpeaker] || primaryVoice,
      text
    );
    return { audioWavDataUrl, speakerVoices };
  }

  if (uniqueSpeakers.length === 2) {
    const speakerVoiceConfigs = uniqueSpeakers.map((speaker) => ({
      speaker,
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: speakerVoices[speaker],
        },
      },
    }));

    const multiSpeakerConfig = {
      responseModalities: ['AUDIO'],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs,
        },
      },
    };

    // Attempt 1: Structured parts with speechMetadata.speaker
    try {
      const { payload } = await callGeminiEndpoint(
        apiKey,
        ttsModel || DEFAULT_TTS_MODEL,
        {
          contents: [
            {
              role: 'user',
              parts: lines.map((l, idx) => ({
                text: l.japanese,
                speechMetadata: { speaker: normalizedSpeakers[idx] },
              })),
            },
          ],
          generationConfig: multiSpeakerConfig,
        },
        'tts'
      );
      const wav = extractInlineAudioDataUrl(payload);
      if (wav) return { audioWavDataUrl: wav, speakerVoices };
    } catch {
      // Try labeled-transcript multi-speaker format before falling back to per-line stitching
    }

    // Attempt 2: Single prompt with explicit `Speaker: line` tags
    try {
      const taggedTranscript = lines
        .map((l, idx) => `${normalizedSpeakers[idx]}: ${l.japanese}`)
        .join('\n');
      const { payload } = await callGeminiEndpoint(
        apiKey,
        ttsModel || DEFAULT_TTS_MODEL,
        {
          contents: [
            {
              role: 'user',
              parts: [{ text: taggedTranscript }],
            },
          ],
          generationConfig: multiSpeakerConfig,
        },
        'tts'
      );
      const wav = extractInlineAudioDataUrl(payload);
      if (wav) return { audioWavDataUrl: wav, speakerVoices };
    } catch {
      // Fall through to per-line synthesis with distinct voices + WAV concatenation
    }
  }

  // 3+ speakers or fallback: synthesize each line with its assigned speaker voice and stitch
  const lineWavs: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const speaker = normalizedSpeakers[i];
    const voice = speakerVoices[speaker] || primaryVoice;
    const lineWav = await synthesizeGeminiSpeech(
      apiKey,
      ttsModel,
      voice,
      lines[i].japanese
    );
    lineWavs.push(lineWav);
  }

  return {
    audioWavDataUrl: concatWavDataUrls(lineWavs, 350),
    speakerVoices,
  };
}

/**
 * Speaks short Japanese text using Gemini AI Voice by default (with LRU cache),
 * automatically falling back to native iOS speech if offline, keyless, or errored.
 */
export async function speakWithPreferredVoice(
  text: string,
  opts: {
    apiKey?: string;
    ttsModel?: string;
    ttsVoice?: string;
    preferGeminiVoice?: boolean;
    rate?: number;
  }
): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText) return;

  const cleanKey = opts.apiKey?.trim() ?? '';
  const shouldUseGemini = opts.preferGeminiVoice !== false && cleanKey.length > 0;

  if (!shouldUseGemini) {
    await speakJapaneseNative(cleanText, opts.rate ?? 0.95);
    return;
  }

  const model = opts.ttsModel || DEFAULT_TTS_MODEL;
  const voice = opts.ttsVoice || 'Kore';
  const cacheKey = `${model}:${voice}:${cleanText}`;

  try {
    let wav = ttsSnippetCache.get(cacheKey);
    if (!wav) {
      wav = await synthesizeGeminiSpeech(cleanKey, model, voice, cleanText);
      if (ttsSnippetCache.size >= MAX_TTS_SNIPPET_CACHE) {
        const oldestKey = ttsSnippetCache.keys().next().value;
        if (oldestKey) ttsSnippetCache.delete(oldestKey);
      }
      ttsSnippetCache.set(cacheKey, wav);
    }
    await playWavDataUrl(wav, opts.rate ?? 1.0);
  } catch {
    await speakJapaneseNative(cleanText, opts.rate ?? 0.95);
  }
}

interface GeneratedDailyJson {
  reading?: {
    title: string;
    tokens: PassageToken[];
    englishTranslation: string;
    quiz: Omit<QuizQuestion, 'id'>[];
  };
  listening?: {
    title: string;
    isDialogue: boolean;
    lines: { speaker?: string; japanese: string; reading: string; english: string }[];
    quiz: Omit<QuizQuestion, 'id'>[];
  };
  newWords?: Array<{
    kanjiForm: string;
    kana: string;
    segments: { text: string; reading?: string }[];
    meaning: string;
    pos: string;
    jlpt: JLPTLevel;
    exampleJa: string;
    exampleEn: string;
  }>;
  newKanji?: Array<{
    char: string;
    meanings: string[];
    onyomi: string[];
    kunyomi: string[];
    sampleWords: string[];
    jlpt: JLPTLevel;
  }>;
  newNameDrills?: Array<{
    kanji: string;
    reading: string;
    kind: 'person' | 'station' | 'place';
    english: string;
    requiredKanji: string[];
    jlpt: JLPTLevel;
    distractors: string[];
  }>;
  weeklyGrammar?: Array<{
    pattern: string;
    meaning: string;
    formation: string;
    explanation: string;
    jlpt: JLPTLevel;
    examples: { ja: string; reading?: string; en: string }[];
    exercises: Array<{
      prompt: string;
      promptTranslation?: string;
      choices: string[];
      correctIndex: number;
      explanation: string;
    }>;
  }>;
  weeklyWriting?: {
    promptTitle: string;
    promptEn: string;
    promptJaHint: string;
    suggestedWords: string[];
  };
}

export interface DailySyncResult {
  updatedState: AppDatabaseState;
  addedWordsCount: number;
  addedKanjiCount: number;
  addedNamesCount: number;
  addedGrammarCount: number;
  ttsWarning?: string;
}

export async function generateDailyAiPack(
  state: AppDatabaseState,
  options?: {
    forceNew?: boolean;
    replenishOnly?: boolean;
    forceWeekly?: boolean;
    prefetchForTomorrow?: boolean;
    dateKey?: string;
    weekKey?: string;
  }
): Promise<DailySyncResult> {
  const apiKey = state.settings.geminiApiKey.trim();
  const textModel = state.settings.textModel || DEFAULT_TEXT_MODEL;
  const ttsModel = state.settings.ttsModel || DEFAULT_TTS_MODEL;
  const ttsVoice = state.settings.ttsVoice || 'Kore';

  const dateKey = options?.dateKey ?? getLocalDateKey();
  const weekKey = options?.weekKey ?? getLocalIsoWeekKey();
  const isPrefetch = Boolean(options?.prefetchForTomorrow);
  const knownKanjiSet = new Set(
    state.kanji.filter((k) => k.status === 'known').map((k) => k.char)
  );

  const knownOrLearningWords = state.words
    .filter((w) => w.status === 'known' || w.status === 'learning')
    .slice(0, 85)
    .map((w) => `${formatWordForKnownKanji(w, knownKanjiSet).display}(${w.kana}:${w.meaning})`);

  const existingWordForms = new Set(state.words.map((w) => w.kanjiForm));
  const existingKanjiChars = new Set(state.kanji.map((k) => k.char));
  const existingNames = new Set(state.nameDrills.map((n) => n.kanji));

  const remainingWordSupply = state.words.filter((w) => w.status !== 'known').length;
  const remainingKanjiSupply = state.kanji.filter((k) => k.status !== 'known').length;

  const needReplenish =
    !isPrefetch &&
    (Boolean(options?.replenishOnly) ||
      remainingWordSupply < 15 ||
      remainingKanjiSupply < 12);

  const needWeekly =
    !isPrefetch &&
    (Boolean(options?.forceWeekly) ||
      (state.lastWeeklySyncWeek !== weekKey && !options?.replenishOnly));

  const recentGrammar = state.grammar
    .slice(0, 6)
    .map((g) => `${g.pattern} (${g.meaning})`);

  const avoidReadingTitles = Object.values(state.dailyReadings)
    .slice(-8)
    .map((r) => r.title);
  const avoidListeningTitles = Object.values(state.dailyListenings)
    .slice(-8)
    .map((l) => l.title);

  const prompt = `You are a meticulous Japanese language tutor designing personalized daily content for a learner at JLPT ${state.activeJlpt}.

STRICT CONSTRAINTS:
1. Known Kanji ONLY: [${Array.from(knownKanjiSet).join(', ')}]
   - In the reading passage tokens, NEVER output a kanji outside the Known Kanji list above. If a word normally uses an unknown kanji, write that part in hiragana in "surface" while keeping accurate "reading" and "meaning".
2. Allowed/familiar vocabulary sample (use these naturally): ${knownOrLearningWords.join(', ')}
3. Grammar practiced: ${recentGrammar.join('; ')}
4. Existing words to avoid duplicating: ${Array.from(existingWordForms).slice(0, 80).join(', ')}
5. Existing kanji to avoid duplicating: ${Array.from(existingKanjiChars).join(', ')}
6. Existing station/person names to avoid duplicating: ${Array.from(existingNames).join(', ')}
7. Create fresh scenarios for date ${dateKey}. Avoid repeating these recent titles/themes: ${[...avoidReadingTitles, ...avoidListeningTitles].join(' | ')}

Produce a single JSON object with these keys:
${
  options?.replenishOnly
    ? ''
    : `
- "reading": {
    "title": string (English title),
    "tokens": array of { "surface": string, "reading": string (hiragana/katakana), "meaning": string (brief English gloss), "isPunctuation"?: boolean }, representing a natural 5-7 sentence short passage with particles and punctuation split cleanly into clickable word tokens,
    "englishTranslation": string,
    "quiz": array of 3 comprehension questions { "question": string, "choices": [4 strings], "correctIndex": number (0..3), "explanation": string }
  },
- "listening": {
    "title": string (English title),
    "isDialogue": boolean (prefer true with 2-3 distinct speakers having a natural everyday exchange),
    "lines": array of 4-6 lines { "speaker": string (e.g. "Tanaka", "Miki", or a 3rd speaker), "japanese": string, "reading": string, "english": string },
    "quiz": array of 3 comprehension questions { "question": string, "choices": [4 strings], "correctIndex": number (0..3), "explanation": string }
  },`
}
${
  needReplenish
    ? `
- "newWords": array of 6 useful ${state.activeJlpt} words NOT in existing words, each with { "kanjiForm": string, "kana": string, "segments": [{ "text": string, "reading"?: string }], "meaning": string, "pos": string, "jlpt": "${state.activeJlpt}", "exampleJa": string, "exampleEn": string },
- "newKanji": array of 3 useful ${state.activeJlpt} kanji NOT in existing kanji, each with { "char": string, "meanings": string[], "onyomi": string[], "kunyomi": string[], "sampleWords": string[], "jlpt": "${state.activeJlpt}" },
- "newNameDrills": array of 4 real Japanese person surnames or train station names NOT in existing names, each with { "kanji": string, "reading": string, "kind": "person" | "station", "english": string, "requiredKanji": string[], "jlpt": "${state.activeJlpt}", "distractors": [3 plausible wrong hiragana readings] },`
    : ''
}
${
  needWeekly
    ? `
- "weeklyGrammar": array of 2 distinct ${state.activeJlpt} grammar patterns (avoid duplicating existing ones), each with { "pattern": string, "meaning": string, "formation": string, "explanation": string, "jlpt": "${state.activeJlpt}", "examples": [2-3 items { "ja": string, "reading": string, "en": string }], "exercises": [4 items { "prompt": string, "promptTranslation": string, "choices": [4 strings], "correctIndex": number, "explanation": string }] },
- "weeklyWriting": { "promptTitle": string, "promptEn": string, "promptJaHint": string, "suggestedWords": string[] }`
    : ''
}

Return ONLY valid JSON.`;

  const { payload, usedModel } = await callGeminiEndpoint(
    apiKey,
    textModel,
    {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7,
      },
    },
    'text'
  );

  const data = parseJsonFromGemini<GeneratedDailyJson>(payload);
  const now = Date.now();

  let updatedWords = [...state.words];
  let updatedKanji = [...state.kanji];
  let updatedNameDrills = [...state.nameDrills];
  let updatedGrammar = [...state.grammar];
  const updatedReadings = { ...state.dailyReadings };
  const updatedListenings = { ...state.dailyListenings };
  const updatedWritings = { ...state.weeklyWritings };

  let addedWordsCount = 0;
  let addedKanjiCount = 0;
  let addedNamesCount = 0;
  let addedGrammarCount = 0;

  if (Array.isArray(data.newWords)) {
    for (const nw of data.newWords) {
      if (!nw.kanjiForm || !nw.kana || existingWordForms.has(nw.kanjiForm)) continue;
      existingWordForms.add(nw.kanjiForm);
      const item: WordItem = {
        id: `w_ai_${now}_${addedWordsCount}`,
        kanjiForm: nw.kanjiForm,
        kana: nw.kana,
        segments:
          Array.isArray(nw.segments) && nw.segments.length > 0
            ? nw.segments
            : [{ text: nw.kanjiForm, reading: nw.kana }],
        meaning: nw.meaning || 'vocabulary item',
        pos: nw.pos || 'noun',
        jlpt: nw.jlpt || state.activeJlpt,
        status: 'learning',
        srs: createInitialSRS(now),
        exampleJa: nw.exampleJa,
        exampleEn: nw.exampleEn,
        addedAt: now,
        source: 'ai',
      };
      updatedWords = [item, ...updatedWords];
      addedWordsCount += 1;
    }
  }

  if (Array.isArray(data.newKanji)) {
    for (const nk of data.newKanji) {
      if (!nk.char || existingKanjiChars.has(nk.char)) continue;
      existingKanjiChars.add(nk.char);
      const item: KanjiItem = {
        id: `kanji_ai_${now}_${addedKanjiCount}`,
        char: nk.char,
        meanings: Array.isArray(nk.meanings) ? nk.meanings : [],
        onyomi: Array.isArray(nk.onyomi) ? nk.onyomi : [],
        kunyomi: Array.isArray(nk.kunyomi) ? nk.kunyomi : [],
        sampleWords: Array.isArray(nk.sampleWords) ? nk.sampleWords : [],
        jlpt: nk.jlpt || state.activeJlpt,
        status: 'learning',
        srs: createInitialSRS(now),
        addedAt: now,
        source: 'ai',
      };
      updatedKanji = [item, ...updatedKanji];
      addedKanjiCount += 1;
    }
  }

  if (Array.isArray(data.newNameDrills)) {
    for (const nn of data.newNameDrills) {
      if (!nn.kanji || !nn.reading || existingNames.has(nn.kanji)) continue;
      existingNames.add(nn.kanji);
      const item: NameExample = {
        id: `name_ai_${now}_${addedNamesCount}`,
        kanji: nn.kanji,
        reading: nn.reading,
        kind: nn.kind || 'station',
        english: nn.english || '',
        requiredKanji: Array.isArray(nn.requiredKanji) ? nn.requiredKanji : [],
        jlpt: nn.jlpt || state.activeJlpt,
        distractors: Array.isArray(nn.distractors) ? nn.distractors.slice(0, 3) : [],
      };
      updatedNameDrills = [item, ...updatedNameDrills];
      addedNamesCount += 1;
    }
  }

  const newGrammarIds: string[] = [];
  if (Array.isArray(data.weeklyGrammar) && data.weeklyGrammar.length > 0) {
    const generatedGrammar: GrammarPoint[] = data.weeklyGrammar.map((g, gIdx) => {
      const gid = `gram_ai_${weekKey}_${now}_${gIdx}`;
      newGrammarIds.push(gid);
      return {
        id: gid,
        pattern: g.pattern,
        meaning: g.meaning,
        formation: g.formation,
        explanation: g.explanation,
        jlpt: g.jlpt || state.activeJlpt,
        weekKey,
        examples: Array.isArray(g.examples) ? g.examples : [],
        exercises: (Array.isArray(g.exercises) ? g.exercises : []).map((ex, eIdx) =>
          shuffleQuizItemChoices({
            id: `${gid}_ex_${eIdx}`,
            prompt: ex.prompt,
            promptTranslation: ex.promptTranslation,
            choices: ex.choices,
            correctIndex: ex.correctIndex,
            explanation: ex.explanation,
          })
        ),
        completed: false,
      };
    });
    updatedGrammar = [...generatedGrammar, ...updatedGrammar];
    addedGrammarCount = generatedGrammar.length;
  }

  if (data.weeklyWriting) {
    const ww: WeeklyWritingTask = {
      id: `writing_${weekKey}_${now}`,
      weekKey,
      promptTitle: data.weeklyWriting.promptTitle,
      promptEn: data.weeklyWriting.promptEn,
      promptJaHint: data.weeklyWriting.promptJaHint || '',
      targetGrammarIds: newGrammarIds,
      suggestedWords: Array.isArray(data.weeklyWriting.suggestedWords)
        ? data.weeklyWriting.suggestedWords
        : [],
      jlpt: state.activeJlpt,
      source: 'ai',
    };
    updatedWritings[weekKey] = ww;
  }

  if (
    data.reading &&
    !options?.replenishOnly &&
    (!state.dailyReadings[dateKey]?.completed || options?.forceNew)
  ) {
    const sanitizedTokens = sanitizeTokensWithKnownKanji(
      data.reading.tokens ?? [],
      knownKanjiSet
    );
    const readingTask: DailyReadingTask = {
      id: `reading_${dateKey}_${now}`,
      dateKey,
      title: data.reading.title || 'Daily Reading Passage',
      jlpt: state.activeJlpt,
      tokens: sanitizedTokens,
      englishTranslation: data.reading.englishTranslation || '',
      quiz: (data.reading.quiz ?? []).map((q, idx) =>
        shuffleQuizItemChoices({
          ...q,
          id: `rq_ai_${now}_${idx}`,
        })
      ),
      completed: false,
      source: 'ai',
    };
    updatedReadings[dateKey] = readingTask;
  }

  let ttsWarning: string | undefined;
  if (
    data.listening &&
    !options?.replenishOnly &&
    (!state.dailyListenings[dateKey]?.completed || options?.forceNew)
  ) {
    let audioWavDataUrl: string | undefined;
    let speakerVoices: Record<string, string> | undefined;
    let audioSource: 'gemini-tts' | 'ios-speech' = 'ios-speech';

    try {
      const synth = await synthesizeDialogueSpeech(
        apiKey,
        ttsModel,
        ttsVoice,
        data.listening.lines ?? []
      );
      audioWavDataUrl = synth.audioWavDataUrl;
      speakerVoices = synth.speakerVoices;
      audioSource = 'gemini-tts';
    } catch (err) {
      ttsWarning =
        err instanceof Error
          ? `Audio fell back to iOS voice (${err.message})`
          : 'Audio fell back to iOS voice.';
    }

    const listeningTask: DailyListeningTask = {
      id: `listening_${dateKey}_${now}`,
      dateKey,
      title: data.listening.title || 'Daily Listening Practice',
      jlpt: state.activeJlpt,
      isDialogue: Boolean(data.listening.isDialogue),
      lines: data.listening.lines ?? [],
      quiz: (data.listening.quiz ?? []).map((q, idx) =>
        shuffleQuizItemChoices({
          ...q,
          id: `lq_ai_${now}_${idx}`,
        })
      ),
      audioWavDataUrl,
      audioSource,
      speakerVoices,
      completed: false,
      playCount: 0,
      source: 'ai',
    };
    updatedListenings[dateKey] = listeningTask;
  }

  const modelWasRetired =
    RETIRED_GEMINI_MODELS.has(normalizeModelId(textModel)) ||
    rejectedModels.has(normalizeModelId(textModel));

  const updatedState: AppDatabaseState = {
    ...state,
    lastAiSyncDate:
      options?.replenishOnly || isPrefetch ? state.lastAiSyncDate : dateKey,
    lastWeeklySyncWeek: needWeekly ? weekKey : state.lastWeeklySyncWeek,
    words: updatedWords,
    kanji: updatedKanji,
    nameDrills: updatedNameDrills,
    grammar: updatedGrammar,
    dailyReadings: updatedReadings,
    dailyListenings: updatedListenings,
    weeklyWritings: updatedWritings,
    settings:
      modelWasRetired && usedModel && usedModel !== state.settings.textModel
        ? { ...state.settings, textModel: usedModel }
        : state.settings,
  };

  return {
    updatedState,
    addedWordsCount,
    addedKanjiCount,
    addedNamesCount,
    addedGrammarCount,
    ttsWarning,
  };
}

export async function gradeWeeklyWriting(
  apiKey: string,
  textModel: string,
  writingTask: WeeklyWritingTask,
  submissionText: string,
  jlptLevel: JLPTLevel
): Promise<WritingGrade> {
  const prompt = `You are a friendly, encouraging Japanese tutor grading a JLPT ${jlptLevel} learner's weekly writing submission.

Prompt title: ${writingTask.promptTitle}
Prompt instructions: ${writingTask.promptEn}
Suggested words: ${writingTask.suggestedWords.join(', ')}

Student's Japanese submission:
"""
${submissionText}
"""

Evaluate grammar, particles, natural phrasing, and spelling/kanji usage appropriately for JLPT ${jlptLevel}. Return ONLY valid JSON with:
{
  "score": number (0 to 100),
  "summary": string (2-3 concise sentences of warm, specific feedback in English),
  "correctedJapanese": string (clean, natural corrected version of the student's text),
  "corrections": [
    { "original": string, "corrected": string, "explanation": string }
  ],
  "grammarUsedWell": string[],
  "nextTip": string (one actionable takeaway for next week)
}`;

  const { payload } = await callGeminiEndpoint(
    apiKey,
    textModel,
    {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    },
    'text'
  );

  const parsed = parseJsonFromGemini<Omit<WritingGrade, 'gradedAt'>>(payload);

  return {
    score: Math.max(0, Math.min(100, Math.round(parsed.score ?? 80))),
    summary: parsed.summary || 'Nice work completing this week’s writing!',
    correctedJapanese: parsed.correctedJapanese || submissionText,
    corrections: Array.isArray(parsed.corrections) ? parsed.corrections : [],
    grammarUsedWell: Array.isArray(parsed.grammarUsedWell) ? parsed.grammarUsedWell : [],
    nextTip: parsed.nextTip || 'Keep practicing short sentences every day!',
    gradedAt: Date.now(),
  };
}
