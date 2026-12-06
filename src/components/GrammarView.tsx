import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { speakJapaneseNative } from '../lib/audio';
import { shuffleChoices } from '../lib/quizShuffle';
import type { GrammarPoint } from '../types';

interface GrammarViewProps {
  grammar: GrammarPoint[];
  currentWeekKey: string;
  hasApiKey: boolean;
  isSyncing: boolean;
  onGenerateWeeklyGrammar: () => Promise<void>;
  onCompleteGrammar: (grammarId: string, score: number) => void;
}

export const GrammarView: React.FC<GrammarViewProps> = ({
  grammar,
  currentWeekKey,
  hasApiKey,
  isSyncing,
  onGenerateWeeklyGrammar,
  onCompleteGrammar,
}) => {
  const [activePointId, setActivePointId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const activePoint = grammar.find((g) => g.id === activePointId) ?? null;

  const shuffledExerciseChoices = useMemo(
    () =>
      activePoint
        ? activePoint.exercises.map((ex) => shuffleChoices(ex.choices))
        : [],
    [activePoint?.id]
  );

  const openPoint = (point: GrammarPoint) => {
    setActivePointId(point.id);
    setAnswers({});
    setSubmitted(false);
  };

  if (activePoint) {
    const allAnswered =
      activePoint.exercises.length > 0 &&
      activePoint.exercises.every((_, idx) => answers[idx] !== undefined);

    const handleSubmit = () => {
      const score = activePoint.exercises.reduce(
        (acc, ex, idx) => (answers[idx] === ex.correctIndex ? acc + 1 : acc),
        0
      );
      setSubmitted(true);
      onCompleteGrammar(activePoint.id, score);
    };

    return (
      <div className="space-y-5 pb-8">
        <div className="flex items-center justify-between pt-1">
          <button
            onClick={() => setActivePointId(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900 min-h-[40px] pr-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Grammar</span>
          </button>
          <span className="px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold">
            {activePoint.jlpt}
          </span>
        </div>

        {/* Rule Card */}
        <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-5 space-y-4">
          <div>
            <h1 className="font-jp text-2xl font-bold text-stone-900">
              {activePoint.pattern}
            </h1>
            <p className="text-sm font-semibold text-violet-700 mt-0.5">
              {activePoint.meaning}
            </p>
          </div>

          <div className="bg-violet-50/70 rounded-2xl p-3.5 border border-violet-200/60">
            <span className="text-[10px] font-bold uppercase tracking-wider text-violet-700 block mb-1">
              Formation
            </span>
            <p className="font-jp text-sm font-semibold text-violet-950">
              {activePoint.formation}
            </p>
          </div>

          <p className="text-sm text-stone-700 leading-relaxed">
            {activePoint.explanation}
          </p>

          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              Examples
            </span>
            {activePoint.examples.map((ex, idx) => (
              <div
                key={idx}
                className="bg-stone-50 rounded-2xl p-3 border border-stone-200/60 flex items-start justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <p className="font-jp text-base font-medium text-stone-900">
                    {ex.ja}
                  </p>
                  {ex.reading && (
                    <p className="font-jp text-xs text-stone-500">{ex.reading}</p>
                  )}
                  <p className="text-xs text-stone-600">{ex.en}</p>
                </div>
                <button
                  onClick={() => void speakJapaneseNative(ex.ja)}
                  className="w-9 h-9 rounded-xl bg-white border border-stone-200 flex items-center justify-center text-indigo-700 shrink-0"
                  aria-label="Hear example"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Practice Exercises */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
            Practice Exercise
          </h2>

          {activePoint.exercises.map((ex, idx) => {
            const picked = answers[idx];
            const choices = shuffledExerciseChoices[idx] ?? [];
            return (
              <div
                key={ex.id}
                className="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm space-y-3"
              >
                <div>
                  <p className="font-jp font-semibold text-base text-stone-900">
                    {idx + 1}. {ex.prompt}
                  </p>
                  {ex.promptTranslation && (
                    <p className="text-xs text-stone-500 mt-0.5">
                      {ex.promptTranslation}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {choices.map((opt) => {
                    const isPicked = picked === opt.originalIndex;
                    const isCorrect = opt.originalIndex === ex.correctIndex;
                    let cls =
                      'border-stone-200 bg-white text-stone-800 hover:border-violet-300';
                    if (submitted) {
                      if (isCorrect) {
                        cls = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold';
                      } else if (isPicked && !isCorrect) {
                        cls = 'border-red-300 bg-red-50 text-red-900';
                      } else {
                        cls = 'border-stone-200/60 bg-stone-50 text-stone-400';
                      }
                    } else if (isPicked) {
                      cls = 'border-violet-500 bg-violet-50 text-violet-950 font-semibold';
                    }

                    return (
                      <button
                        key={`${ex.id}-${opt.originalIndex}`}
                        type="button"
                        disabled={submitted}
                        onClick={() =>
                          setAnswers((prev) => ({ ...prev, [idx]: opt.originalIndex }))
                        }
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left font-jp text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 transition flex items-center justify-between gap-2 ${cls}`}
                      >
                        <span>{opt.text}</span>
                        {submitted && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {submitted && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {submitted && (
                  <p className="text-xs text-stone-600 bg-stone-50 rounded-xl p-2.5 border border-stone-200/60 font-jp">
                    {ex.explanation}
                  </p>
                )}
              </div>
            );
          })}

          {!submitted ? (
            <button
              disabled={!allAnswered}
              onClick={handleSubmit}
              className="w-full min-h-[48px] rounded-2xl bg-violet-700 disabled:bg-stone-300 text-white font-semibold text-sm transition"
            >
              Check Grammar Practice
            </button>
          ) : (
            <button
              onClick={() => setActivePointId(null)}
              className="w-full min-h-[48px] rounded-2xl bg-emerald-700 text-white font-semibold text-sm"
            >
              Done · Back to Grammar List
            </button>
          )}
        </div>
      </div>
    );
  }

  const thisWeeks = grammar.filter((g) => g.weekKey === currentWeekKey);
  const library = grammar.filter((g) => g.weekKey !== currentWeekKey);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Grammar</h1>
          <p className="text-xs text-stone-500">
            Weekly grammar phenomena &amp; drills
          </p>
        </div>

        {hasApiKey && (
          <button
            disabled={isSyncing}
            onClick={() => void onGenerateWeeklyGrammar()}
            className="px-3 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold flex items-center gap-1.5 transition"
          >
            {isSyncing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>New Weekly Set</span>
          </button>
        )}
      </div>

      {thisWeeks.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
            This Week ({currentWeekKey})
          </h2>
          {thisWeeks.map((g) => (
            <GrammarRowCard key={g.id} point={g} onClick={() => openPoint(g)} />
          ))}
        </section>
      )}

      {library.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
            Additional &amp; Bridge Patterns
          </h2>
          {library.map((g) => (
            <GrammarRowCard key={g.id} point={g} onClick={() => openPoint(g)} />
          ))}
        </section>
      )}
    </div>
  );
};

const GrammarRowCard: React.FC<{ point: GrammarPoint; onClick: () => void }> = ({
  point,
  onClick,
}) => (
  <button
    onClick={onClick}
    className="w-full text-left bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm hover:border-violet-300 transition flex items-center justify-between gap-3"
  >
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
          point.completed
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-violet-100 text-violet-700'
        }`}
      >
        {point.completed ? (
          <CheckCircle2 className="w-5 h-5" />
        ) : (
          <BookMarked className="w-5 h-5" />
        )}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-jp font-bold text-base text-stone-900">
            {point.pattern}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-bold">
            {point.jlpt}
          </span>
        </div>
        <p className="text-xs text-stone-500 truncate mt-0.5">{point.meaning}</p>
      </div>
    </div>
    <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
  </button>
);
