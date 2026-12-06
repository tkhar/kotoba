import { createInitialDatabaseState } from '../data/starterContent';
import {
  DEFAULT_TEXT_MODEL,
  DEFAULT_TTS_MODEL,
  RETIRED_GEMINI_MODELS,
  normalizeModelId,
} from '../services/gemini';
import type { AppDatabaseState, DailyListeningTask } from '../types';

const DB_NAME = 'kotoba_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const STATE_KEY = 'state_v1';

let memoryFallback: AppDatabaseState | null = null;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadAppState(): Promise<AppDatabaseState> {
  try {
    const db = await openDatabase();
    return await new Promise<AppDatabaseState>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => {
        if (req.result && typeof req.result === 'object') {
          resolve(hydrateLoadedState(req.result as AppDatabaseState));
        } else {
          const fresh = createInitialDatabaseState();
          resolve(fresh);
        }
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read state'));
    });
  } catch {
    if (!memoryFallback) {
      memoryFallback = createInitialDatabaseState();
    }
    return memoryFallback;
  }
}

export async function saveAppState(state: AppDatabaseState): Promise<void> {
  memoryFallback = state;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to save state'));
    });
  } catch {
    // Memory fallback already updated
  }
}

export async function resetAppState(): Promise<AppDatabaseState> {
  const fresh = createInitialDatabaseState();
  await saveAppState(fresh);
  return fresh;
}

function hydrateLoadedState(raw: AppDatabaseState): AppDatabaseState {
  const defaults = createInitialDatabaseState();
  const rawTextModel = normalizeModelId(raw.settings?.textModel ?? '');
  const rawTtsModel = normalizeModelId(raw.settings?.ttsModel ?? '');
  const textModel =
    !rawTextModel || RETIRED_GEMINI_MODELS.has(rawTextModel)
      ? DEFAULT_TEXT_MODEL
      : rawTextModel;
  const ttsModel =
    !rawTtsModel || RETIRED_GEMINI_MODELS.has(rawTtsModel)
      ? DEFAULT_TTS_MODEL
      : rawTtsModel;

  return {
    ...defaults,
    ...raw,
    settings: {
      ...defaults.settings,
      ...(raw.settings ?? {}),
      textModel,
      ttsModel,
      preferGeminiVoice: raw.settings?.preferGeminiVoice ?? true,
    },
    words: Array.isArray(raw.words) && raw.words.length > 0 ? raw.words : defaults.words,
    kanji: Array.isArray(raw.kanji) && raw.kanji.length > 0 ? raw.kanji : defaults.kanji,
    nameDrills:
      Array.isArray(raw.nameDrills) && raw.nameDrills.length > 0
        ? raw.nameDrills
        : defaults.nameDrills,
    grammar:
      Array.isArray(raw.grammar) && raw.grammar.length > 0 ? raw.grammar : defaults.grammar,
    dailyReadings: raw.dailyReadings ?? defaults.dailyReadings,
    dailyListenings: raw.dailyListenings ?? defaults.dailyListenings,
    weeklyWritings: raw.weeklyWritings ?? defaults.weeklyWritings,
  };
}

export interface BackupEnvelope {
  app: 'Kotoba';
  schemaVersion: number;
  exportedAt: string;
  data: AppDatabaseState;
}

/**
 * Serializes the full app database to compact JSON for backup/Google Drive/iCloud Drive.
 * Strips large cached TTS WAV strings so backup files stay small (~150 KB).
 */
export function createBackupPayload(
  state: AppDatabaseState,
  includeApiKey = false
): string {
  const compactListenings: Record<string, DailyListeningTask> = {};
  for (const [k, task] of Object.entries(state.dailyListenings)) {
    const { audioWavDataUrl: _stripped, ...rest } = task;
    compactListenings[k] = {
      ...rest,
      audioSource: 'ios-speech',
    };
  }

  const sanitizedState: AppDatabaseState = {
    ...state,
    dailyListenings: compactListenings,
    settings: {
      ...state.settings,
      geminiApiKey: includeApiKey ? state.settings.geminiApiKey : '',
    },
  };

  const envelope: BackupEnvelope = {
    app: 'Kotoba',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: sanitizedState,
  };

  return JSON.stringify(envelope, null, 2);
}

export function parseBackupPayload(
  rawJson: string,
  preserveApiKey?: string
): AppDatabaseState {
  const parsed = JSON.parse(rawJson) as Partial<BackupEnvelope> | Partial<AppDatabaseState>;
  const candidate =
    'app' in parsed && parsed.app === 'Kotoba' && parsed.data
      ? parsed.data
      : (parsed as Partial<AppDatabaseState>);

  if (
    !candidate ||
    !Array.isArray(candidate.words) ||
    !Array.isArray(candidate.kanji) ||
    !Array.isArray(candidate.grammar)
  ) {
    throw new Error('This file does not look like a valid Kotoba backup JSON.');
  }

  const hydrated = hydrateLoadedState(candidate as AppDatabaseState);
  if (preserveApiKey && !hydrated.settings.geminiApiKey) {
    hydrated.settings.geminiApiKey = preserveApiKey;
  }
  return hydrated;
}
