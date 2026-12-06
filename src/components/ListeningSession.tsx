import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  speakJapaneseNative,
  stopActiveAudio,
  stopNativeSpeech,
} from '../lib/audio';
import { shuffleChoices } from '../lib/quizShuffle';
import type { DailyListeningTask } from '../types';

interface ListeningSessionProps {
  task: DailyListeningTask;
  hasApiKey: boolean;
  preferGeminiVoice: boolean;
  onSpeak: (text: string, rate?: number) => void;
  onGenerateGeminiAudio?: () => Promise<void>;
  onIncrementPlayCount: () => void;
  onCompleteQuiz: (score: number, userAnswers: number[]) => void;
  onBack: () => void;
}

export const ListeningSession: React.FC<ListeningSessionProps> = ({
  task,
  hasApiKey,
  preferGeminiVoice,
  onSpeak,
  onGenerateGeminiAudio,
  onIncrementPlayCount,
  onCompleteQuiz,
  onBack,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playbackCancelledRef = useRef(false);
  const autoSynthRef = useRef<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [slowMode, setSlowMode] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState<number | null>(null);
  const [showTranscript, setShowTranscript] = useState(task.completed);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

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

  useEffect(() => {
    return () => {
      playbackCancelledRef.current = true;
      stopActiveAudio();
      stopNativeSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  // Automatically upgrade to multi-speaker Gemini voice by default when API key is configured
  useEffect(() => {
    if (!hasApiKey || !preferGeminiVoice || !onGenerateGeminiAudio) return;
    const uniqueSpeakers = new Set(
      task.lines.map((l) => l.speaker?.trim() || 'Narrator')
    );
    const needsMultiSpeakerUpgrade =
      uniqueSpeakers.size >= 2 &&
      (!task.speakerVoices || Object.keys(task.speakerVoices).length < 2);
    const needsAudio = !task.audioWavDataUrl || needsMultiSpeakerUpgrade;

    if (needsAudio && autoSynthRef.current !== task.id && !isGeneratingAudio) {
      autoSynthRef.current = task.id;
      void handleUpgradeToGeminiAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, hasApiKey, preferGeminiVoice, task.audioWavDataUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = slowMode ? 0.8 : 1.0;
    }
  }, [slowMode]);

  const handleTogglePlay = async () => {
    setAudioError(null);

    if (task.audioWavDataUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.playbackRate = slowMode ? 0.8 : 1.0;
        if (audioRef.current.currentTime === 0 || audioRef.current.ended) {
          onIncrementPlayCount();
        }
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch {
          setAudioError('Tap Play again to start audio on iOS.');
        }
      }
      return;
    }

    // Native iOS speech fallback line-by-line
    if (isPlaying) {
      playbackCancelledRef.current = true;
      stopNativeSpeech();
      setIsPlaying(false);
      setActiveLineIdx(null);
      return;
    }

    playbackCancelledRef.current = false;
    setIsPlaying(true);
    onIncrementPlayCount();
    const rate = slowMode ? 0.72 : 0.94;

    for (let i = 0; i < task.lines.length; i++) {
      if (playbackCancelledRef.current) break;
      setActiveLineIdx(i);
      await speakJapaneseNative(task.lines[i].japanese, rate);
    }

    setIsPlaying(false);
    setActiveLineIdx(null);
  };

  const handleReplayFromStart = async () => {
    if (task.audioWavDataUrl && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = slowMode ? 0.8 : 1.0;
      onIncrementPlayCount();
      await audioRef.current.play();
      setIsPlaying(true);
      return;
    }
    playbackCancelledRef.current = true;
    stopNativeSpeech();
    setIsPlaying(false);
    setTimeout(() => {
      void handleTogglePlay();
    }, 60);
  };

  const handleUpgradeToGeminiAudio = async () => {
    if (!onGenerateGeminiAudio) return;
    setIsGeneratingAudio(true);
    setAudioError(null);
    try {
      await onGenerateGeminiAudio();
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Failed to generate AI audio.');
    } finally {
      setIsGeneratingAudio(false);
    }
  };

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
    setShowTranscript(true);
    onCompleteQuiz(score, answerArray);
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900 min-h-[40px] pr-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Today</span>
        </button>

        <span className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold">
          {task.audioSource === 'gemini-tts'
            ? task.speakerVoices && Object.keys(task.speakerVoices).length >= 2
              ? 'Gemini Multi-Voice'
              : 'Gemini AI Voice'
            : 'Device Japanese Voice'}
        </span>
      </div>

      {/* Audio Player Card */}
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-5 space-y-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Daily Listening · {task.jlpt}
          </span>
          <h1 className="text-lg font-bold text-stone-900 mt-0.5">{task.title}</h1>
          <p className="text-xs text-stone-500 mt-1">
            Listen first before checking the transcript, then answer the 3 questions below.
          </p>
        </div>

        {task.audioWavDataUrl && (
          <audio
            ref={audioRef}
            src={task.audioWavDataUrl}
            onEnded={() => setIsPlaying(false)}
            onPause={() => setIsPlaying(false)}
            className="hidden"
          />
        )}

        <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/70 flex flex-col items-center gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={handleReplayFromStart}
              aria-label="Replay from start"
              className="w-11 h-11 rounded-full bg-white border border-stone-200 text-stone-600 hover:text-stone-900 flex items-center justify-center shadow-sm"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full bg-indigo-700 hover:bg-indigo-800 active:scale-95 text-white flex items-center justify-center shadow-md transition"
            >
              {isPlaying ? (
                <Pause className="w-7 h-7" />
              ) : (
                <Play className="w-7 h-7 ml-0.5" />
              )}
            </button>

            <button
              onClick={() => setSlowMode((s) => !s)}
              className={`min-w-[54px] h-11 px-3 rounded-full text-xs font-bold border transition ${
                slowMode
                  ? 'bg-sky-100 border-sky-300 text-sky-900'
                  : 'bg-white border-stone-200 text-stone-600'
              }`}
            >
              {slowMode ? '0.8×' : '1.0×'}
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-stone-500">
            <span>Plays: {task.playCount}</span>
            <span>·</span>
            <span>{task.lines.length} spoken lines</span>
          </div>

          {task.speakerVoices && Object.keys(task.speakerVoices).length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {Object.entries(task.speakerVoices).map(([speaker, voice]) => (
                <span
                  key={speaker}
                  className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-semibold text-stone-600"
                >
                  {speaker} · {voice}
                </span>
              ))}
            </div>
          )}
        </div>

        {isGeneratingAudio && (
          <div className="w-full px-3 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Synthesizing multi-speaker Gemini Japanese audio...</span>
          </div>
        )}

        {!task.audioWavDataUrl && !isGeneratingAudio && hasApiKey && onGenerateGeminiAudio && (
          <button
            disabled={isGeneratingAudio}
            onClick={handleUpgradeToGeminiAudio}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Synthesize Natural Gemini AI Voice for This Clip</span>
          </button>
        )}

        {audioError && (
          <p className="text-xs text-red-600 bg-red-50 rounded-xl px-3 py-2">
            {audioError}
          </p>
        )}

        {/* Transcript Toggle */}
        <div>
          <button
            onClick={() => setShowTranscript((v) => !v)}
            className="text-xs font-semibold text-stone-600 hover:text-indigo-700 flex items-center gap-1.5"
          >
            {showTranscript ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>
              {showTranscript
                ? 'Hide Japanese script & translation'
                : 'Reveal Japanese script & translation'}
            </span>
          </button>

          {showTranscript && (
            <div className="mt-3 space-y-2.5">
              {task.lines.map((line, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSpeak(line.japanese, slowMode ? 0.8 : 1.0)}
                  className={`w-full text-left p-3 rounded-2xl border transition flex items-start justify-between gap-2 ${
                    activeLineIdx === idx
                      ? 'bg-indigo-50 border-indigo-300'
                      : 'bg-stone-50 border-stone-200/70 hover:bg-stone-100/70'
                  }`}
                >
                  <div className="space-y-1">
                    {line.speaker && (
                      <span className="text-[11px] font-bold text-indigo-700 uppercase">
                        {line.speaker}
                      </span>
                    )}
                    <p className="font-jp text-base font-medium text-stone-900">
                      {line.japanese}
                    </p>
                    <p className="font-jp text-xs text-stone-500">{line.reading}</p>
                    <p className="text-xs text-stone-600">{line.english}</p>
                  </div>
                  <Volume2 className="w-4 h-4 text-stone-400 shrink-0 mt-1" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Comprehension Quiz */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 px-1">
          Listening Comprehension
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
