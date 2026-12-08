import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Flame,
  Headphones,
  Loader2,
  PenLine,
  RefreshCw,
  Settings,
  Sparkles,
  BookMarked,
} from 'lucide-react';
import type { RoadmapSummary } from '../lib/roadmap';
import type { JlptProgressSummary } from '../lib/srs';
import type {
  DailyListeningTask,
  DailyReadingTask,
  GrammarPoint,
  WeeklyWritingTask,
} from '../types';

interface TodayViewProps {
  todayKey: string;
  weekKey: string;
  streak: number;
  progress: JlptProgressSummary;
  roadmapSummary: RoadmapSummary;
  hasApiKey: boolean;
  preferGeminiVoice: boolean;
  lastAiSyncDate?: string;
  isSyncing: boolean;
  retryingInBackground?: boolean;
  hasTomorrowAiPack?: boolean;
  syncError?: string | null;
  ttsWarning?: string | null;
  readingTask?: DailyReadingTask;
  listeningTask?: DailyListeningTask;
  weeklyGrammar: GrammarPoint[];
  weeklyWriting?: WeeklyWritingTask;
  dueCardsCount: number;
  onSyncDailyAi: (forceNew?: boolean) => void;
  onOpenReading: () => void;
  onOpenListening: () => void;
  onOpenWriting: () => void;
  onGoToRoadmap: () => void;
  onGoToGrammar: () => void;
  onGoToStudy: () => void;
  onOpenSettings: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  todayKey,
  weekKey,
  streak,
  progress,
  roadmapSummary,
  hasApiKey,
  preferGeminiVoice,
  lastAiSyncDate,
  isSyncing,
  retryingInBackground = false,
  hasTomorrowAiPack = false,
  syncError,
  ttsWarning,
  readingTask,
  listeningTask,
  weeklyGrammar,
  weeklyWriting,
  dueCardsCount,
  onSyncDailyAi,
  onOpenReading,
  onOpenListening,
  onOpenWriting,
  onGoToRoadmap,
  onGoToGrammar,
  onGoToStudy,
  onOpenSettings,
}) => {
  const currentCheckpoint =
    roadmapSummary.checkpoints[roadmapSummary.currentCheckpointIndex];
  const todayHasAiPack =
    readingTask?.source === 'ai' && listeningTask?.source === 'ai';
  const needsDailySync =
    hasApiKey && !todayHasAiPack && lastAiSyncDate !== todayKey;
  const grammarDoneCount = weeklyGrammar.filter((g) => g.completed).length;

  return (
    <div className="space-y-5 pb-6">
      {/* Top Bar */}
      <header className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center font-jp font-bold text-lg shadow-sm">
            言
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-stone-900 leading-tight">
              Kotoba
            </h1>
            <p className="text-[11px] font-medium text-stone-500">{todayKey}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-semibold"
            title="Daily streak"
          >
            <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            <span>{streak}</span>
          </div>
          <div className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200/80 text-indigo-800 text-xs font-bold">
            JLPT {progress.activeLevel}
          </div>
          <button
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="w-9 h-9 rounded-full bg-white border border-stone-200/80 flex items-center justify-center text-stone-600 hover:text-stone-900 hover:bg-stone-50 transition"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Roadmap Checkpoint Strip */}
      <button
        type="button"
        onClick={onGoToRoadmap}
        className="w-full text-left bg-white rounded-2xl border border-stone-200/80 p-3.5 shadow-sm hover:border-indigo-300 transition space-y-2"
      >
        <div className="flex items-center justify-between text-xs">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">
              Checkpoint {roadmapSummary.currentCheckpointIndex + 1}/
              {roadmapSummary.checkpoints.length} · {roadmapSummary.targetPercent}% to{' '}
              {roadmapSummary.targetJlpt}
            </span>
            <span className="font-semibold text-stone-800 truncate block">
              {currentCheckpoint?.title ?? 'JLPT N1 Summit'}
            </span>
          </div>
          <span className="text-xs font-semibold text-indigo-700 shrink-0 flex items-center gap-0.5">
            <span>View Roadmap</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
        <div className="h-2 bg-stone-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-600 to-emerald-600 rounded-full transition-all duration-500"
            style={{ width: `${roadmapSummary.targetPercent}%` }}
          />
        </div>
      </button>

      {/* AI Sync Banner */}
      {hasApiKey ? (
        <div
          className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
            needsDailySync
              ? 'bg-indigo-700 text-white border-indigo-700 shadow-sm'
              : 'bg-white text-stone-700 border-stone-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles
              className={`w-4 h-4 shrink-0 ${
                needsDailySync ? 'text-amber-300' : 'text-indigo-600'
              }`}
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">
                {isSyncing
                  ? 'Auto-syncing today’s reading & audio...'
                  : retryingInBackground
                  ? 'Gemini is busy — retrying automatically in background'
                  : needsDailySync
                  ? 'Syncing today’s AI reading & audio...'
                  : hasTomorrowAiPack
                  ? 'Today synced · Tomorrow preloaded ✓'
                  : 'Today’s AI pack is synced'}
              </p>
              {syncError && (
                <p
                  className={`text-[11px] mt-0.5 line-clamp-2 ${
                    needsDailySync ? 'text-red-200' : 'text-rose-600'
                  }`}
                >
                  {syncError}
                </p>
              )}
              {ttsWarning && !syncError && (
                <p className="text-[11px] text-amber-700 mt-0.5">{ttsWarning}</p>
              )}
            </div>
          </div>
          <button
            disabled={isSyncing}
            onClick={() => onSyncDailyAi(!needsDailySync)}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
              needsDailySync
                ? 'bg-white text-indigo-800 hover:bg-indigo-50'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {isSyncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{needsDailySync ? 'Retry' : 'Refresh'}</span>
          </button>
        </div>
      ) : (
        <button
          onClick={onOpenSettings}
          className="w-full text-left rounded-2xl p-3.5 bg-indigo-50/70 border border-indigo-200/70 flex items-center justify-between gap-3 hover:bg-indigo-50 transition"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-indigo-950">
                Using built-in Day 1 pack
              </p>
              <p className="text-[11px] text-indigo-800/80">
                Add a free Gemini API key in Settings for daily AI stories, voice &amp; grading
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-indigo-500 shrink-0" />
        </button>
      )}

      {/* Daily Practice Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Today’s Practice
          </h2>
          {dueCardsCount > 0 && (
            <button
              onClick={onGoToStudy}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900"
            >
              {dueCardsCount} flashcards due →
            </button>
          )}
        </div>

        {/* Daily Reading */}
        <button
          onClick={onOpenReading}
          className="w-full text-left bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm hover:border-indigo-300 active:scale-[0.99] transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                readingTask?.completed
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {readingTask?.completed ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <BookOpen className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                  Daily Reading
                </span>
                {readingTask?.source === 'ai' && (
                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                    AI
                  </span>
                )}
              </div>
              <p className="font-semibold text-stone-900 truncate mt-0.5">
                {readingTask?.title ?? 'Loading passage...'}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                {readingTask?.completed
                  ? `Completed · Quiz ${readingTask.quizScore ?? 0}/${readingTask.quiz.length}`
                  : 'Known-kanji passage + 3 quiz questions'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
        </button>

        {/* Daily Listening */}
        <button
          onClick={onOpenListening}
          className="w-full text-left bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm hover:border-indigo-300 active:scale-[0.99] transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                listeningTask?.completed
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-sky-100 text-sky-700'
              }`}
            >
              {listeningTask?.completed ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Headphones className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
                  Daily Listening
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-stone-100 text-stone-600 text-[10px] font-medium">
                  {listeningTask?.audioSource === 'gemini-tts'
                    ? listeningTask.speakerVoices &&
                      Object.keys(listeningTask.speakerVoices).length >= 2
                      ? 'Gemini Multi-Voice'
                      : 'Gemini Voice'
                    : hasApiKey && preferGeminiVoice
                    ? 'Gemini Voice'
                    : 'Device Voice'}
                </span>
              </div>
              <p className="font-semibold text-stone-900 truncate mt-0.5">
                {listeningTask?.title ?? 'Loading listening...'}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                {listeningTask?.completed
                  ? `Completed · Quiz ${listeningTask.quizScore ?? 0}/${listeningTask.quiz.length}`
                  : 'Audio clip + comprehension quiz'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
        </button>
      </section>

      {/* Weekly Focus */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500">
            This Week ({weekKey})
          </h2>
        </div>

        {/* Weekly Grammar */}
        <button
          onClick={onGoToGrammar}
          className="w-full text-left bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm hover:border-indigo-300 active:scale-[0.99] transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wide text-violet-700">
                Weekly Grammar
              </span>
              <p className="font-semibold text-stone-900 truncate mt-0.5 font-jp">
                {weeklyGrammar.length > 0
                  ? weeklyGrammar.map((g) => g.pattern).join('  ·  ')
                  : 'Explore grammar patterns'}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                {grammarDoneCount}/{weeklyGrammar.length} patterns practiced this week
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
        </button>

        {/* Weekly Writing */}
        <button
          onClick={onOpenWriting}
          className="w-full text-left bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm hover:border-indigo-300 active:scale-[0.99] transition flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                weeklyWriting?.grade
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              {weeklyWriting?.grade ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <PenLine className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-rose-700">
                  Weekly Writing Prompt
                </span>
                {weeklyWriting?.grade && (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    {weeklyWriting.grade.score}/100
                  </span>
                )}
              </div>
              <p className="font-semibold text-stone-900 truncate mt-0.5">
                {weeklyWriting?.promptTitle ?? 'Weekly writing'}
              </p>
              <p className="text-xs text-stone-500 mt-0.5">
                {weeklyWriting?.grade
                  ? 'Graded by AI tutor · Tap to review feedback'
                  : 'Write 3–5 sentences & submit for AI grading'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-stone-400 shrink-0" />
        </button>
      </section>
    </div>
  );
};
