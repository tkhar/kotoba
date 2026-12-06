import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, Sparkles } from 'lucide-react';
import { CALIBRATION_QUESTIONS } from '../data/starterContent';
import { shuffleChoices } from '../lib/quizShuffle';
import type { CalibrationSummary } from '../types';

interface OnboardingCalibrationProps {
  onComplete: (
    answers: Record<string, number | null>,
    optionalApiKey?: string
  ) => CalibrationSummary;
  onFinishToApp: () => void;
}

export const OnboardingCalibration: React.FC<OnboardingCalibrationProps> = ({
  onComplete,
  onFinishToApp,
}) => {
  const [phase, setPhase] = useState<'welcome' | 'quiz' | 'summary'>('welcome');
  const [quizRunId, setQuizRunId] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [summary, setSummary] = useState<CalibrationSummary | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');

  const shuffledByQuestion = useMemo(
    () => CALIBRATION_QUESTIONS.map((q) => shuffleChoices(q.choices)),
    [quizRunId]
  );

  const question = CALIBRATION_QUESTIONS[currentIndex];
  const currentChoices = shuffledByQuestion[currentIndex] ?? [];
  const progressPct = Math.round(
    ((currentIndex + 1) / CALIBRATION_QUESTIONS.length) * 100
  );

  const handleAnswer = (originalChoiceIndex: number | null) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const nextAnswers = { ...answers, [question.id]: originalChoiceIndex };
    setAnswers(nextAnswers);

    if (currentIndex + 1 < CALIBRATION_QUESTIONS.length) {
      setCurrentIndex(currentIndex + 1);
    } else {
      const result = onComplete(nextAnswers);
      setSummary(result);
      setPhase('summary');
    }
  };

  const handleQuickBaseline = () => {
    // Assumes solid core Tier 1-2 N5 baseline while queuing Tier 3-4 for active study
    const baselineAnswers: Record<string, number | null> = {};
    for (const q of CALIBRATION_QUESTIONS) {
      baselineAnswers[q.id] = q.tier <= 2 ? q.correctIndex : null;
    }
    const result = onComplete(baselineAnswers);
    setSummary(result);
    setPhase('summary');
  };

  const handleEnterApp = () => {
    if (apiKeyInput.trim() && summary) {
      onComplete(answers, apiKeyInput.trim());
    }
    onFinishToApp();
  };

  if (phase === 'welcome') {
    return (
      <div className="min-h-screen bg-washi flex flex-col justify-center px-5 py-10 max-w-lg mx-auto pt-safe pb-safe">
        <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-red-600 text-white flex items-center justify-center font-jp text-2xl font-bold shadow-sm">
              言
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900">
                Kotoba
              </h1>
              <p className="text-sm text-stone-500">
                Calm, daily JLPT Japanese practice
              </p>
            </div>
          </div>

          <div className="space-y-3 text-sm text-stone-700 leading-relaxed">
            <p>
              Every day gets you one focused <strong>Reading</strong> passage built only from kanji you know, one <strong>Listening</strong> clip, and quick <strong>Word, Kanji &amp; Station Name</strong> drills—plus weekly <strong>Grammar</strong> and <strong>Writing</strong>.
            </p>
            <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/70 space-y-2">
              <p className="font-semibold text-stone-800 text-xs uppercase tracking-wider">
                2-Minute N5 Calibration
              </p>
              <p className="text-stone-600">
                Answer 16 quick questions so Kotoba knows which N5 words and kanji you already recognize—and which ones belong in your review queue.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={() => {
                setQuizRunId((n) => n + 1);
                setCurrentIndex(0);
                setAnswers({});
                setPhase('quiz');
              }}
              className="w-full min-h-[48px] bg-indigo-700 hover:bg-indigo-800 active:scale-[0.99] text-white font-semibold rounded-2xl flex items-center justify-center gap-2 transition"
            >
              <span>Start 2-Minute Calibration</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={handleQuickBaseline}
              className="w-full min-h-[44px] text-sm font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition"
            >
              Skip quiz &amp; start with basic N5 baseline
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'quiz' && question) {
    return (
      <div className="min-h-screen bg-washi flex flex-col px-5 py-6 max-w-lg mx-auto pt-safe pb-safe">
        <div className="space-y-2 mb-6">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>
              Calibration · Tier {question.tier}/4 ({question.category.toUpperCase()})
            </span>
            <span>
              {currentIndex + 1} / {CALIBRATION_QUESTIONS.length}
            </span>
          </div>
          <div className="h-2 w-full bg-stone-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-between gap-6">
          <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 space-y-5">
            <div className="space-y-1">
              <p className="text-sm font-medium text-stone-500">{question.prompt}</p>
              {question.subtext && (
                <p className="text-xs text-indigo-700 font-medium">{question.subtext}</p>
              )}
            </div>

            <div className="py-4 px-4 rounded-2xl bg-stone-50 border border-stone-200/60 text-center">
              <p className="font-jp text-2xl sm:text-3xl font-semibold text-stone-900 leading-relaxed">
                {question.japanese}
              </p>
            </div>

            <div key={question.id} className="space-y-2.5">
              {currentChoices.map((opt, displayIdx) => (
                <button
                  key={`${question.id}-${opt.originalIndex}`}
                  type="button"
                  onClick={() => handleAnswer(opt.originalIndex)}
                  className="w-full min-h-[48px] px-4 py-3 text-left rounded-2xl border border-stone-200 hover:border-indigo-400 hover:bg-indigo-50/50 active:bg-indigo-100/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 font-medium text-stone-800 transition flex items-center gap-3"
                >
                  <span className="w-6 h-6 rounded-full bg-stone-100 text-stone-500 text-xs font-semibold flex items-center justify-center shrink-0">
                    {String.fromCharCode(65 + displayIdx)}
                  </span>
                  <span className="font-jp text-sm sm:text-base">{opt.text}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => handleAnswer(null)}
            className="w-full min-h-[46px] rounded-2xl border border-stone-300/80 bg-white/80 hover:bg-stone-100 text-stone-600 text-sm font-medium flex items-center justify-center gap-2 transition"
          >
            <HelpCircle className="w-4 h-4" />
            <span>Not sure yet (add to study queue)</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-washi flex flex-col justify-center px-5 py-8 max-w-lg mx-auto pt-safe pb-safe">
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-stone-900">Bank Calibrated!</h2>
            <p className="text-sm text-stone-500">
              {summary?.totalCorrect ?? 0} of {summary?.totalQuestions ?? 16} checked as comfortable
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="bg-stone-50 rounded-2xl p-3 border border-stone-200/60">
            <p className="text-2xl font-bold text-emerald-700">
              {summary?.knownWordsCount ?? 0}
            </p>
            <p className="text-xs text-stone-500 mt-0.5">Known Words</p>
          </div>
          <div className="bg-stone-50 rounded-2xl p-3 border border-stone-200/60">
            <p className="text-2xl font-bold text-indigo-700">
              {summary?.knownKanjiCount ?? 0}
            </p>
            <p className="text-xs text-stone-500 mt-0.5">Known Kanji</p>
          </div>
          <div className="bg-stone-50 rounded-2xl p-3 border border-stone-200/60">
            <p className="text-2xl font-bold text-amber-600">
              {summary?.learningCount ?? 0}
            </p>
            <p className="text-xs text-stone-500 mt-0.5">To Study</p>
          </div>
        </div>

        <div className="bg-indigo-50/70 rounded-2xl p-4 border border-indigo-200/60 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Optional: Connect Gemini AI Key Now</span>
          </div>
          <p className="text-xs text-indigo-900/80 leading-relaxed">
            Paste a free Google AI Studio key for daily custom passages, AI Japanese voice, and writing grading—or add it later in Settings.
          </p>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="AIza... (optional)"
            className="w-full px-3 py-2 text-sm bg-white rounded-xl border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <button
          onClick={handleEnterApp}
          className="w-full min-h-[48px] bg-indigo-700 hover:bg-indigo-800 text-white font-semibold rounded-2xl flex items-center justify-center gap-2 transition"
        >
          <span>Start Day 1 Practice</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
