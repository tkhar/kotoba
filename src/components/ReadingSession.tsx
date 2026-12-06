import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Languages,
  Volume2,
  XCircle,
} from 'lucide-react';
import { speakJapaneseNative } from '../lib/audio';
import { containsKanji } from '../lib/orthography';
import { shuffleChoices } from '../lib/quizShuffle';
import type { DailyReadingTask, PassageToken } from '../types';

interface ReadingSessionProps {
  task: DailyReadingTask;
  defaultFurigana: boolean;
  onBack: () => void;
  onCompleteQuiz: (score: number, userAnswers: number[]) => void;
}

export const ReadingSession: React.FC<ReadingSessionProps> = ({
  task,
  defaultFurigana,
  onBack,
  onCompleteQuiz,
}) => {
  const [showFurigana, setShowFurigana] = useState(defaultFurigana);
  const [showTranslation, setShowTranslation] = useState(task.completed);
  const [selectedTokenIndex, setSelectedTokenIndex] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>(
    task.userAnswers
      ? Object.fromEntries(task.userAnswers.map((v, i) => [i, v]))
      : {}
  );
  const [submitted, setSubmitted] = useState(task.completed);

  const shuffledQuizChoices = useMemo(
    () => task.quiz.map((q) => shuffleChoices(q.choices)),
    [task.id, task.quiz]
  );

  const selectedToken: PassageToken | null =
    selectedTokenIndex !== null ? task.tokens[selectedTokenIndex] ?? null : null;

  const fullJapaneseText = task.tokens.map((t) => t.surface).join('');

  const allAnswered =
    task.quiz.length > 0 &&
    task.quiz.every((_, idx) => answers[idx] !== undefined);

  const handleSubmitQuiz = () => {
    const answerArray = task.quiz.map((_, idx) => answers[idx] ?? -1);
    const score = task.quiz.reduce(
      (acc, q, idx) => (answerArray[idx] === q.correctIndex ? acc + 1 : acc),
      0
    );
    setSubmitted(true);
    setShowTranslation(true);
    onCompleteQuiz(score, answerArray);
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900 min-h-[40px] pr-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Today</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setShowFurigana((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1 ${
              showFurigana
                ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                : 'bg-white border-stone-200 text-stone-600'
            }`}
          >
            {showFurigana ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>Furigana</span>
          </button>

          <button
            onClick={() => speakJapaneseNative(fullJapaneseText, 0.9)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-stone-200 text-stone-700 hover:bg-stone-50 flex items-center gap-1"
          >
            <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Listen</span>
          </button>
        </div>
      </div>

      {/* Passage Card */}
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
              Daily Reading · {task.jlpt}
            </span>
            <h1 className="text-lg font-bold text-stone-900">{task.title}</h1>
          </div>
          {submitted && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
              Done
            </span>
          )}
        </div>

        <p className="text-xs text-stone-400">
          Tap any word below to see its reading and meaning. Only kanji you know appear as kanji.
        </p>

        <div className="font-jp text-[20px] leading-[2.4rem] text-stone-900 bg-stone-50/70 rounded-2xl p-4 border border-stone-200/60 flex flex-wrap items-baseline gap-y-1">
          {task.tokens.map((token, idx) => {
            if (token.isPunctuation) {
              return (
                <span key={idx} className="text-stone-700 select-none">
                  {token.surface}
                </span>
              );
            }

            const isSelected = selectedTokenIndex === idx;
            const hasKanji = containsKanji(token.surface);

            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setSelectedTokenIndex(isSelected ? null : idx);
                }}
                className={`px-0.5 rounded-lg transition ${
                  isSelected
                    ? 'bg-indigo-100 text-indigo-900 ring-1 ring-indigo-300'
                    : 'hover:bg-stone-200/60'
                }`}
              >
                {showFurigana && hasKanji && token.reading ? (
                  <ruby>
                    {token.surface}
                    <rt className="text-[10px] text-indigo-700 font-medium">
                      {token.reading}
                    </rt>
                  </ruby>
                ) : (
                  token.surface
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Token Inspector */}
        {selectedToken && (
          <div className="bg-indigo-50/80 border border-indigo-200/70 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-jp text-lg font-bold text-indigo-950">
                  {selectedToken.surface}
                </span>
                {selectedToken.reading && (
                  <span className="font-jp text-sm text-indigo-700">
                    ({selectedToken.reading})
                  </span>
                )}
              </div>
              {selectedToken.meaning && (
                <p className="text-xs text-indigo-900/80 mt-0.5">
                  {selectedToken.meaning}
                </p>
              )}
            </div>
            <button
              onClick={() =>
                speakJapaneseNative(selectedToken.reading || selectedToken.surface)
              }
              className="w-10 h-10 rounded-xl bg-white border border-indigo-200 flex items-center justify-center text-indigo-700 hover:bg-indigo-100 shrink-0"
              aria-label="Speak word"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* English Translation Toggle */}
        <div>
          <button
            onClick={() => setShowTranslation((v) => !v)}
            className="text-xs font-semibold text-stone-600 hover:text-indigo-700 flex items-center gap-1.5"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>
              {showTranslation ? 'Hide English translation' : 'Show English translation'}
            </span>
          </button>
          {showTranslation && (
            <p className="mt-2 text-sm text-stone-600 leading-relaxed bg-stone-50 rounded-xl p-3 border border-stone-200/60">
              {task.englishTranslation}
            </p>
          )}
        </div>
      </div>

      {/* Comprehension Quiz */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
          Comprehension Quiz
        </h2>

        {task.quiz.map((q, qIdx) => {
          const picked = answers[qIdx];
          const choices = shuffledQuizChoices[qIdx] ?? [];
          return (
            <div
              key={q.id}
              className="bg-white rounded-2xl border border-stone-200/80 p-4 shadow-sm space-y-3"
            >
              <p className="font-semibold text-sm text-stone-900">
                {qIdx + 1}. {q.question}
              </p>
              <div className="space-y-2">
                {choices.map((opt) => {
                  const isPicked = picked === opt.originalIndex;
                  const isCorrect = opt.originalIndex === q.correctIndex;
                  let style =
                    'border-stone-200 bg-white text-stone-800 hover:border-indigo-300';

                  if (submitted) {
                    if (isCorrect) {
                      style = 'border-emerald-400 bg-emerald-50 text-emerald-900';
                    } else if (isPicked && !isCorrect) {
                      style = 'border-red-300 bg-red-50 text-red-900';
                    } else {
                      style = 'border-stone-200/60 bg-stone-50 text-stone-400';
                    }
                  } else if (isPicked) {
                    style = 'border-indigo-500 bg-indigo-50 text-indigo-950 font-semibold';
                  }

                  return (
                    <button
                      key={`${q.id}-${opt.originalIndex}`}
                      type="button"
                      disabled={submitted}
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [qIdx]: opt.originalIndex }))
                      }
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition flex items-center justify-between gap-2 ${style}`}
                    >
                      <span className="font-jp">{opt.text}</span>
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
                  {q.explanation}
                </p>
              )}
            </div>
          );
        })}

        {!submitted ? (
          <button
            disabled={!allAnswered}
            onClick={handleSubmitQuiz}
            className="w-full min-h-[48px] bg-indigo-700 disabled:bg-stone-300 text-white font-semibold rounded-2xl transition"
          >
            Check Answers
          </button>
        ) : (
          <button
            onClick={onBack}
            className="w-full min-h-[48px] bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-2xl transition"
          >
            Finish &amp; Return to Today
          </button>
        )}
      </div>
    </div>
  );
};
