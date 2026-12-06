import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { speakJapaneseNative } from '../lib/audio';
import type { GrammarPoint, WeeklyWritingTask } from '../types';

interface WritingSessionProps {
  task: WeeklyWritingTask;
  pastTasks: WeeklyWritingTask[];
  grammarList: GrammarPoint[];
  hasApiKey: boolean;
  onSaveDraft: (text: string) => void;
  onSubmitForGrading: (text: string) => Promise<void>;
  onOpenSettings: () => void;
  onBack: () => void;
}

export const WritingSession: React.FC<WritingSessionProps> = ({
  task,
  pastTasks,
  grammarList,
  hasApiKey,
  onSaveDraft,
  onSubmitForGrading,
  onOpenSettings,
  onBack,
}) => {
  const [text, setText] = useState(task.submissionText ?? '');
  const [isGrading, setIsGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectedGrammar, setInspectedGrammar] = useState<GrammarPoint | null>(null);

  const targetGrammar = grammarList.filter((g) =>
    task.targetGrammarIds.includes(g.id)
  );

  const handleGrade = async () => {
    if (!text.trim()) return;
    setIsGrading(true);
    setError(null);
    try {
      await onSubmitForGrading(text.trim());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to grade your writing.'
      );
    } finally {
      setIsGrading(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center justify-between pt-1">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900 min-h-[40px] pr-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Today</span>
        </button>
        <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {task.weekKey} · {task.jlpt}
        </span>
      </div>

      {/* Prompt Card */}
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-5 space-y-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
            Weekly Writing Prompt
          </span>
          <h1 className="text-lg font-bold text-stone-900 mt-0.5">
            {task.promptTitle}
          </h1>
          <p className="text-sm text-stone-700 leading-relaxed mt-2">
            {task.promptEn}
          </p>
        </div>

        {task.promptJaHint && (
          <div className="bg-stone-50 rounded-2xl p-3 border border-stone-200/60">
            <p className="font-jp text-xs text-stone-600">{task.promptJaHint}</p>
          </div>
        )}

        {targetGrammar.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Target Grammar (tap for rule)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {targetGrammar.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() =>
                    setInspectedGrammar((cur) => (cur?.id === g.id ? null : g))
                  }
                  className="px-2.5 py-1 rounded-xl bg-violet-50 border border-violet-200 text-violet-800 font-jp text-xs font-semibold"
                >
                  {g.pattern}
                </button>
              ))}
            </div>
            {inspectedGrammar && (
              <div className="bg-violet-50/70 rounded-2xl p-3 border border-violet-200 text-xs space-y-1">
                <p className="font-bold text-violet-950 font-jp">
                  {inspectedGrammar.pattern} — {inspectedGrammar.meaning}
                </p>
                <p className="text-violet-900 font-jp">
                  {inspectedGrammar.formation}
                </p>
              </div>
            )}
          </div>
        )}

        {task.suggestedWords.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Suggested Words
            </span>
            <div className="flex flex-wrap gap-1.5">
              {task.suggestedWords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => setText((t) => (t ? `${t}${word}` : word))}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-jp text-xs"
                >
                  + {word}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Editor Card */}
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-5 space-y-3">
        <div className="flex items-center justify-between">
          <label
            htmlFor="weekly-writing-textarea"
            className="text-xs font-bold uppercase tracking-wider text-stone-500"
          >
            Your Japanese Response
          </label>
          <span className="text-xs text-stone-400">{text.length} chars</span>
        </div>

        <textarea
          id="weekly-writing-textarea"
          rows={5}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onSaveDraft(e.target.value);
          }}
          placeholder="ここに日本語で書いてください..."
          className="w-full p-3.5 rounded-2xl bg-stone-50 border border-stone-200 font-jp text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />

        {error && (
          <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        {hasApiKey ? (
          <button
            disabled={isGrading || text.trim().length < 4}
            onClick={() => void handleGrade()}
            className="w-full min-h-[48px] rounded-2xl bg-indigo-700 hover:bg-indigo-800 disabled:bg-stone-300 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            {isGrading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Grading with Gemini Tutor...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>
                  {task.grade ? 'Resubmit for AI Grading' : 'Submit for AI Grading'}
                </span>
              </>
            )}
          </button>
        ) : (
          <div className="space-y-2">
            <button
              onClick={onOpenSettings}
              className="w-full min-h-[46px] rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold text-xs flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Add Gemini API Key in Settings to Grade Writing</span>
            </button>
            <p className="text-[11px] text-stone-400 text-center">
              Your draft is automatically saved locally on this device.
            </p>
          </div>
        )}
      </div>

      {/* AI Tutor Grade Result */}
      {task.grade && (
        <div className="bg-white rounded-3xl border border-emerald-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <h2 className="font-bold text-stone-900">AI Tutor Feedback</h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-sm">
              {task.grade.score} / 100
            </span>
          </div>

          <p className="text-sm text-stone-700 leading-relaxed">
            {task.grade.summary}
          </p>

          <div className="bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200/70 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Natural Corrected Version
              </span>
              <button
                onClick={() => void speakJapaneseNative(task.grade!.correctedJapanese)}
                className="text-emerald-700 p-1"
                aria-label="Listen to corrected Japanese"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            <p className="font-jp text-base font-medium text-emerald-950 leading-relaxed">
              {task.grade.correctedJapanese}
            </p>
          </div>

          {task.grade.corrections.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Notes &amp; Corrections
              </span>
              {task.grade.corrections.map((c, idx) => (
                <div
                  key={idx}
                  className="bg-stone-50 rounded-2xl p-3 border border-stone-200/60 text-xs space-y-1"
                >
                  <p className="font-jp">
                    <span className="line-through text-rose-600">{c.original}</span>
                    <span className="mx-1.5 text-stone-400">→</span>
                    <span className="font-bold text-emerald-700">{c.corrected}</span>
                  </p>
                  <p className="text-stone-600">{c.explanation}</p>
                </div>
              ))}
            </div>
          )}

          {task.grade.nextTip && (
            <div className="bg-indigo-50/70 rounded-2xl p-3 border border-indigo-200/60 text-xs text-indigo-950">
              <strong>Next tip:</strong> {task.grade.nextTip}
            </div>
          )}
        </div>
      )}

      {/* Past Weeks Archive */}
      {pastTasks.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
            Past Weekly Prompts
          </h3>
          {pastTasks.map((pt) => (
            <div
              key={pt.id}
              className="bg-white rounded-2xl border border-stone-200/80 p-3.5 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-stone-800">{pt.promptTitle}</span>
                <span className="text-stone-400">{pt.weekKey}</span>
              </div>
              {pt.submissionText && (
                <p className="font-jp text-stone-600">{pt.submissionText}</p>
              )}
              {pt.grade && (
                <p className="font-semibold text-emerald-700">
                  Score: {pt.grade.score}/100
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
