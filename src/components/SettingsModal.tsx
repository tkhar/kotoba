import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  Share,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { GEMINI_VOICE_POOL } from '../lib/audio';
import {
  DEFAULT_TEXT_MODEL,
  DEFAULT_TTS_MODEL,
  RETIRED_GEMINI_MODELS,
  discoverGeminiModels,
  normalizeModelId,
  verifyGeminiApiKey,
} from '../services/gemini';
import type { UserSettings } from '../types';

interface SettingsModalProps {
  settings: UserSettings;
  onSaveSettings: (next: UserSettings) => void;
  onExportBackup: (includeApiKey: boolean) => void;
  onImportBackup: (jsonText: string) => void;
  onRerunCalibration: () => void;
  onResetAll: () => void;
  onClose: () => void;
}

const GEMINI_VOICES = [...GEMINI_VOICE_POOL];

const TEXT_MODEL_PRESETS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-flash-latest',
];

const TTS_MODEL_PRESETS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

function sanitizeInitialModel(
  model: string,
  fallback: string
): string {
  const clean = normalizeModelId(model || '');
  return !clean || RETIRED_GEMINI_MODELS.has(clean) ? fallback : clean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onSaveSettings,
  onExportBackup,
  onImportBackup,
  onRerunCalibration,
  onResetAll,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [apiKey, setApiKey] = useState(settings.geminiApiKey);
  const [showKey, setShowKey] = useState(false);
  const [textModel, setTextModel] = useState(() =>
    sanitizeInitialModel(settings.textModel, DEFAULT_TEXT_MODEL)
  );
  const [ttsModel, setTtsModel] = useState(() =>
    sanitizeInitialModel(settings.ttsModel, DEFAULT_TTS_MODEL)
  );
  const [discoveredTextModels, setDiscoveredTextModels] = useState<string[]>([]);
  const [discoveredTtsModels, setDiscoveredTtsModels] = useState<string[]>([]);
  const [ttsVoice, setTtsVoice] = useState(settings.ttsVoice);
  const [preferGeminiVoice, setPreferGeminiVoice] = useState(
    settings.preferGeminiVoice ?? true
  );
  const [showFuriganaDefault, setShowFuriganaDefault] = useState(
    settings.showFuriganaDefault
  );
  const [includeKeyInBackup, setIncludeKeyInBackup] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const trimmed = settings.geminiApiKey.trim();
    if (!trimmed) return;
    let cancelled = false;
    void discoverGeminiModels(trimmed)
      .then((res) => {
        if (cancelled) return;
        setDiscoveredTextModels(res.textModels);
        setDiscoveredTtsModels(res.ttsModels);
      })
      .catch(() => {
        // Silent background refresh; explicit errors surface on Verify & Save
      });
    return () => {
      cancelled = true;
    };
  }, [settings.geminiApiKey]);

  const textModelOptions = useMemo(
    () =>
      Array.from(
        new Set([...discoveredTextModels, ...TEXT_MODEL_PRESETS, textModel].filter(Boolean))
      ),
    [discoveredTextModels, textModel]
  );

  const ttsModelOptions = useMemo(
    () =>
      Array.from(
        new Set([...discoveredTtsModels, ...TTS_MODEL_PRESETS, ttsModel].filter(Boolean))
      ),
    [discoveredTtsModels, ttsModel]
  );

  const handleSaveAndVerify = async () => {
    const trimmed = apiKey.trim();
    const nextSettings: UserSettings = {
      geminiApiKey: trimmed,
      textModel,
      ttsModel,
      ttsVoice,
      preferGeminiVoice,
      showFuriganaDefault,
    };

    if (!trimmed) {
      onSaveSettings(nextSettings);
      setStatusMsg({ type: 'ok', text: 'Settings saved (no API key set).' });
      return;
    }

    setVerifying(true);
    setStatusMsg(null);
    try {
      const res = await verifyGeminiApiKey(trimmed, textModel, ttsModel);
      setTextModel(res.verifiedTextModel);
      setTtsModel(res.verifiedTtsModel);
      setDiscoveredTextModels(res.textModels);
      setDiscoveredTtsModels(res.ttsModels);
      onSaveSettings({
        ...nextSettings,
        textModel: res.verifiedTextModel,
        ttsModel: res.verifiedTtsModel,
      });
      setStatusMsg({
        type: 'ok',
        text: `Verified! Connected to ${res.verifiedTextModel}.`,
      });
    } catch (err) {
      onSaveSettings(nextSettings);
      setStatusMsg({
        type: 'err',
        text:
          err instanceof Error
            ? `Saved locally, but check failed: ${err.message}`
            : 'Saved locally, but verification failed.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      onImportBackup(content);
      setStatusMsg({ type: 'ok', text: 'Backup restored successfully!' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to import backup.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center">
      <div className="bg-washi w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-xl p-5 space-y-5 pb-safe">
        <div className="flex items-center justify-between sticky top-0 bg-washi py-1 z-10">
          <h2 className="text-lg font-bold text-stone-900">Settings &amp; Sync</h2>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-full bg-white border border-stone-200 flex items-center justify-center text-stone-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Gemini API Key Card */}
        <section className="bg-white rounded-2xl border border-stone-200/80 p-4 space-y-3">
          <div>
            <h3 className="font-bold text-sm text-stone-900">
              Google Gemini API (Text + Natural Japanese Audio)
            </h3>
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
              1. Visit <strong>aistudio.google.com</strong> and create a free API key.
              <br />
              2. Paste it below—it stays only in your iPhone’s local storage.
            </p>
          </div>

          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIza..."
              className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-stone-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={() => setShowKey((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-stone-400 hover:text-stone-700"
              aria-label="Toggle API key visibility"
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] font-semibold text-stone-500 block mb-1">
                Text &amp; Grading Model
              </label>
              <select
                value={textModel}
                onChange={(e) => setTextModel(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-stone-200 bg-white font-mono text-[11px]"
              >
                {textModelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-stone-500 block mb-1">
                Japanese TTS Voice
              </label>
              <select
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-stone-200 bg-white"
              >
                {GEMINI_VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="text-[11px] font-semibold text-stone-500 block mb-1">
              TTS Model
            </label>
            <select
              value={ttsModel}
              onChange={(e) => setTtsModel(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl border border-stone-200 bg-white font-mono text-[11px]"
            >
              {ttsModelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between pt-1 text-xs font-medium text-stone-700">
            <span>Default to Gemini AI Voice (falls back to device voice offline)</span>
            <input
              type="checkbox"
              checked={preferGeminiVoice}
              onChange={(e) => setPreferGeminiVoice(e.target.checked)}
              className="w-4 h-4 accent-indigo-700"
            />
          </label>

          <label className="flex items-center justify-between pt-1 text-xs font-medium text-stone-700">
            <span>Show furigana by default in readings</span>
            <input
              type="checkbox"
              checked={showFuriganaDefault}
              onChange={(e) => setShowFuriganaDefault(e.target.checked)}
              className="w-4 h-4 accent-indigo-700"
            />
          </label>

          {statusMsg && (
            <div
              className={`rounded-xl px-3 py-2 text-xs flex items-start gap-2 ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-rose-50 text-rose-800'
              }`}
            >
              {statusMsg.type === 'ok' && (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <button
            disabled={verifying}
            onClick={() => void handleSaveAndVerify()}
            className="w-full min-h-[44px] rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{apiKey.trim() ? 'Verify & Save Settings' : 'Save Settings'}</span>
          </button>
        </section>

        {/* Backup & Google Drive / iCloud File Sync */}
        <section className="bg-white rounded-2xl border border-stone-200/80 p-4 space-y-3">
          <div>
            <h3 className="font-bold text-sm text-stone-900">
              Backup &amp; Restore (Google Drive / iCloud / Files)
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Export your word bank, kanji bank, and progress as one compact JSON file to save in Google Drive or iCloud Drive.
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-stone-600">
            <input
              type="checkbox"
              checked={includeKeyInBackup}
              onChange={(e) => setIncludeKeyInBackup(e.target.checked)}
              className="accent-indigo-700"
            />
            <span>Include API key inside exported backup file</span>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => onExportBackup(includeKeyInBackup)}
              className="min-h-[44px] rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 font-semibold text-xs flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4 text-indigo-600" />
              <span>Export JSON</span>
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 font-semibold text-xs flex items-center justify-center gap-1.5"
            >
              <Upload className="w-4 h-4 text-emerald-600" />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </div>
        </section>

        {/* Install on iPhone Card */}
        <section className="bg-white rounded-2xl border border-stone-200/80 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-indigo-600" />
            <h3 className="font-bold text-sm text-stone-900">
              Install on iPhone Home Screen
            </h3>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed">
            Open this app in <strong>Safari</strong> on your iPhone, tap the{' '}
            <Share className="w-3.5 h-3.5 inline -mt-0.5 text-indigo-600" />{' '}
            <strong>Share</strong> button, and choose{' '}
            <strong>Add to Home Screen</strong>. It launches full-screen like a native app and never expires.
          </p>
        </section>

        {/* Calibration & Reset */}
        <section className="bg-white rounded-2xl border border-stone-200/80 p-4 space-y-2.5">
          <button
            onClick={onRerunCalibration}
            className="w-full min-h-[42px] rounded-xl border border-stone-200 text-stone-700 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-stone-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Re-run JLPT N5 Calibration Quiz</span>
          </button>

          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="w-full min-h-[40px] rounded-xl text-rose-700 font-semibold text-xs hover:bg-rose-50"
            >
              Reset All Local Data
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmReset(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-stone-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={onResetAll}
                className="flex-1 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
