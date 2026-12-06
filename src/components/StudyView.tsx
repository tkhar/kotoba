import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Shuffle, Volume2 } from 'lucide-react';
import { formatWordForKnownKanji } from '../lib/orthography';
import { JLPT_ORDER } from '../lib/srs';
import { GrammarView } from './GrammarView';
import type {
  GrammarPoint,
  JLPTLevel,
  KanjiItem,
  SRSGrade,
  WordItem,
} from '../types';

interface StudyViewProps {
  words: WordItem[];
  kanji: KanjiItem[];
  grammar: GrammarPoint[];
  currentWeekKey: string;
  activeJlpt: JLPTLevel;
  hasApiKey: boolean;
  isSyncing: boolean;
  initialSubMode?: 'words' | 'grammar';
  onSpeak: (text: string, rate?: number) => void;
  onGradeWord: (wordId: string, grade: SRSGrade) => void;
  onGenerateWeeklyGrammar: () => Promise<void>;
  onCompleteGrammar: (grammarId: string, score: number) => void;
}

type StudyTab = 'words' | 'grammar';
type WordDeckMode = 'srs' | 'level' | 'random';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const StudyView: React.FC<StudyViewProps> = ({
  words,
  kanji,
  grammar,
  currentWeekKey,
  activeJlpt,
  hasApiKey,
  isSyncing,
  initialSubMode = 'words',
  onSpeak,
  onGradeWord,
  onGenerateWeeklyGrammar,
  onCompleteGrammar,
}) => {
  const [studyTab, setStudyTab] = useState<StudyTab>(initialSubMode);

  // Word Flashcard state
  const [wordMode, setWordMode] = useState<WordDeckMode>('srs');
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel>(activeJlpt);
  const [randomSeed, setRandomSeed] = useState(1);
  const [wordIdx, setWordIdx] = useState(0);
  const [wordFlipped, setWordFlipped] = useState(false);
  const [peekFullWordKanji, setPeekFullWordKanji] = useState(false);

  useEffect(() => {
    setStudyTab(initialSubMode);
  }, [initialSubMode]);

  const knownKanjiSet = useMemo(
    () => new Set(kanji.filter((k) => k.status === 'known').map((k) => k.char)),
    [kanji]
  );

  // Build Word Deck
  const wordDeck = useMemo(() => {
    const now = Date.now();
    if (wordMode === 'srs') {
      const due = words.filter(
        (w) =>
          w.status === 'learning' ||
          (w.status === 'known' && w.srs.nextReviewAt <= now)
      );
      if (due.length > 0) return due.slice(0, 15);
      const unseen = words.filter((w) => w.status === 'unseen');
      return (unseen.length > 0 ? unseen : words).slice(0, 12);
    }
    if (wordMode === 'level') {
      const lvl = words.filter((w) => w.jlpt === selectedLevel);
      return lvl.length > 0 ? lvl : words.slice(0, 12);
    }
    void randomSeed;
    return shuffleArray(words).slice(0, 10);
  }, [words, wordMode, selectedLevel, randomSeed]);

  const currentWord = wordDeck[wordIdx % Math.max(1, wordDeck.length)];

  const handleGradeCurrentWord = (grade: SRSGrade) => {
    if (!currentWord) return;
    onGradeWord(currentWord.id, grade);
    setWordFlipped(false);
    setPeekFullWordKanji(false);
    setWordIdx((i) => (i + 1 >= wordDeck.length ? 0 : i + 1));
  };

  const wordFormatted = currentWord
    ? formatWordForKnownKanji(currentWord, knownKanjiSet)
    : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Top Segmented Toggle */}
      <div className="pt-1">
        <div className="bg-stone-200/70 p-1 rounded-2xl grid grid-cols-2 gap-1">
          <button
            onClick={() => setStudyTab('words')}
            className={`min-h-[40px] rounded-xl text-sm font-semibold transition ${
              studyTab === 'words'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Words
          </button>
          <button
            onClick={() => setStudyTab('grammar')}
            className={`min-h-[40px] rounded-xl text-sm font-semibold transition ${
              studyTab === 'grammar'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Grammar
          </button>
        </div>
      </div>

      {studyTab === 'words' ? (
        <div className="space-y-4">
          {/* Deck Filter Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['srs', 'Smart SRS'],
                  ['level', 'By Level'],
                  ['random', 'Random 10'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => {
                    setWordMode(mode);
                    setWordIdx(0);
                    setWordFlipped(false);
                    if (mode === 'random') setRandomSeed((s) => s + 1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1 ${
                    wordMode === mode
                      ? 'bg-indigo-700 text-white border-indigo-700'
                      : 'bg-white text-stone-600 border-stone-200'
                  }`}
                >
                  {mode === 'random' && <Shuffle className="w-3 h-3" />}
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {wordMode === 'level' && (
              <select
                value={selectedLevel}
                onChange={(e) => {
                  setSelectedLevel(e.target.value as JLPTLevel);
                  setWordIdx(0);
                  setWordFlipped(false);
                }}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-stone-200 text-stone-700"
              >
                {JLPT_ORDER.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            )}
          </div>

          {currentWord && wordFormatted ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-stone-500 px-1">
                <span>
                  Card {(wordIdx % wordDeck.length) + 1} of {wordDeck.length}
                </span>
                <span className="capitalize">
                  {currentWord.jlpt} · {currentWord.status}
                </span>
              </div>

              {/* Word Flashcard */}
              <div
                onClick={() => setWordFlipped((f) => !f)}
                className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 min-h-[270px] flex flex-col justify-between cursor-pointer active:scale-[0.99] transition"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 text-[11px] font-semibold">
                    {currentWord.pos}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSpeak(currentWord.kana);
                    }}
                    className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 flex items-center justify-center"
                    aria-label="Speak word"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-center my-4 space-y-2">
                  <p className="font-jp text-4xl font-bold text-stone-900">
                    {peekFullWordKanji || wordFlipped
                      ? currentWord.kanjiForm
                      : wordFormatted.display}
                  </p>
                  {wordFormatted.hasUnknownKanji && !wordFlipped && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPeekFullWordKanji((p) => !p);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      <Eye className="w-3 h-3" />
                      <span>
                        {peekFullWordKanji
                          ? 'Hide unlearned kanji'
                          : 'Unlearned kanji shown in kana (peek kanji)'}
                      </span>
                    </button>
                  )}

                  {wordFlipped && (
                    <div className="pt-3 border-t border-stone-100 space-y-2">
                      <p className="font-jp text-base font-medium text-indigo-700">
                        {currentWord.kana}
                      </p>
                      <p className="text-lg font-bold text-stone-900">
                        {currentWord.meaning}
                      </p>
                      {currentWord.exampleJa && (
                        <div className="bg-stone-50 rounded-2xl p-3 text-left space-y-1 mt-2">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-jp text-sm text-stone-800">
                              {currentWord.exampleJa}
                            </p>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSpeak(currentWord.exampleJa!);
                              }}
                              className="text-indigo-600 shrink-0 p-1"
                              aria-label="Speak example"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {currentWord.exampleEn && (
                            <p className="text-xs text-stone-500">
                              {currentWord.exampleEn}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-center text-xs text-stone-400">
                  {wordFlipped ? 'Rate how well you knew this' : 'Tap card to reveal meaning'}
                </p>
              </div>

              {wordFlipped ? (
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    onClick={() => handleGradeCurrentWord('again')}
                    className="min-h-[48px] rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-semibold text-sm transition"
                  >
                    Again
                  </button>
                  <button
                    onClick={() => handleGradeCurrentWord('good')}
                    className="min-h-[48px] rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-semibold text-sm transition"
                  >
                    Good
                  </button>
                  <button
                    onClick={() => handleGradeCurrentWord('easy')}
                    className="min-h-[48px] rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-semibold text-sm transition"
                  >
                    Easy
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setWordFlipped(true)}
                  className="w-full min-h-[48px] rounded-2xl bg-indigo-700 text-white font-semibold text-sm"
                >
                  Show Meaning
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-6 text-center text-sm text-stone-500 border border-stone-200">
              No words in this filter yet.
            </div>
          )}
        </div>
      ) : (
        <GrammarView
          grammar={grammar}
          currentWeekKey={currentWeekKey}
          hasApiKey={hasApiKey}
          isSyncing={isSyncing}
          onSpeak={onSpeak}
          onGenerateWeeklyGrammar={onGenerateWeeklyGrammar}
          onCompleteGrammar={onCompleteGrammar}
        />
      )}
    </div>
  );
};
