import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  RotateCw,
  Shuffle,
  Train,
  User,
  Volume2,
  XCircle,
} from 'lucide-react';
import { speakJapaneseNative } from '../lib/audio';
import { romajiToHiragana } from '../lib/kana';
import { formatWordForKnownKanji } from '../lib/orthography';
import { JLPT_ORDER } from '../lib/srs';
import type {
  JLPTLevel,
  KanjiItem,
  NameExample,
  SRSGrade,
  WordItem,
} from '../types';

interface StudyViewProps {
  words: WordItem[];
  kanji: KanjiItem[];
  nameDrills: NameExample[];
  activeJlpt: JLPTLevel;
  onGradeWord: (wordId: string, grade: SRSGrade) => void;
  onGradeKanji: (kanjiId: string, grade: SRSGrade) => void;
  onRecordNameDrill: (
    drillId: string,
    requiredKanji: string[],
    wasCorrect: boolean
  ) => void;
}

type StudyTab = 'words' | 'kanji';
type WordDeckMode = 'srs' | 'level' | 'random';
type KanjiSubMode = 'flashcards' | 'names';
type NameFilter = 'all' | 'station' | 'person';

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
  nameDrills,
  activeJlpt,
  onGradeWord,
  onGradeKanji,
  onRecordNameDrill,
}) => {
  const [studyTab, setStudyTab] = useState<StudyTab>('words');

  // Word Flashcard state
  const [wordMode, setWordMode] = useState<WordDeckMode>('srs');
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel>(activeJlpt);
  const [randomSeed, setRandomSeed] = useState(1);
  const [wordIdx, setWordIdx] = useState(0);
  const [wordFlipped, setWordFlipped] = useState(false);
  const [peekFullWordKanji, setPeekFullWordKanji] = useState(false);

  // Kanji Flashcard state
  const [kanjiSubMode, setKanjiSubMode] = useState<KanjiSubMode>('flashcards');
  const [kanjiMode, setKanjiMode] = useState<'srs' | 'level' | 'random'>('srs');
  const [kanjiIdx, setKanjiIdx] = useState(0);
  const [kanjiFlipped, setKanjiFlipped] = useState(false);

  // Station & Person Name Drill state
  const [nameFilter, setNameFilter] = useState<NameFilter>('all');
  const [nameIdx, setNameIdx] = useState(0);
  const [answerInputMode, setAnswerInputMode] = useState<'choices' | 'type'>('choices');
  const [typedInput, setTypedInput] = useState('');
  const [drillFeedback, setDrillFeedback] = useState<{
    picked: string;
    correct: boolean;
  } | null>(null);

  const knownKanjiSet = useMemo(
    () => new Set(kanji.filter((k) => k.status === 'known').map((k) => k.char)),
    [kanji]
  );

  // Build Word Deck
  const wordDeck = useMemo(() => {
    const now = Date.now();
    if (wordMode === 'srs') {
      const due = words.filter(
        (w) => w.status === 'learning' || (w.status === 'known' && w.srs.nextReviewAt <= now)
      );
      if (due.length > 0) return due.slice(0, 15);
      const unseen = words.filter((w) => w.status === 'unseen');
      return (unseen.length > 0 ? unseen : words).slice(0, 12);
    }
    if (wordMode === 'level') {
      const lvl = words.filter((w) => w.jlpt === selectedLevel);
      return lvl.length > 0 ? lvl : words.slice(0, 12);
    }
    // random 10
    void randomSeed;
    return shuffleArray(words).slice(0, 10);
  }, [words, wordMode, selectedLevel, randomSeed]);

  const currentWord = wordDeck[wordIdx % Math.max(1, wordDeck.length)];

  // Build Kanji Deck
  const kanjiDeck = useMemo(() => {
    const now = Date.now();
    if (kanjiMode === 'srs') {
      const due = kanji.filter(
        (k) => k.status === 'learning' || (k.status === 'known' && k.srs.nextReviewAt <= now)
      );
      if (due.length > 0) return due.slice(0, 15);
      const unseen = kanji.filter((k) => k.status === 'unseen');
      return (unseen.length > 0 ? unseen : kanji).slice(0, 12);
    }
    if (kanjiMode === 'level') {
      const lvl = kanji.filter((k) => k.jlpt === selectedLevel);
      return lvl.length > 0 ? lvl : kanji.slice(0, 12);
    }
    void randomSeed;
    return shuffleArray(kanji).slice(0, 10);
  }, [kanji, kanjiMode, selectedLevel, randomSeed]);

  const currentKanji = kanjiDeck[kanjiIdx % Math.max(1, kanjiDeck.length)];

  // Build Name Drill Deck
  const nameDeck = useMemo(() => {
    const filtered = nameDrills.filter((n) => {
      if (nameFilter === 'all') return true;
      if (nameFilter === 'station') return n.kind === 'station' || n.kind === 'place';
      return n.kind === 'person';
    });
    return filtered.length > 0 ? filtered : nameDrills;
  }, [nameDrills, nameFilter]);

  const currentDrill = nameDeck[nameIdx % Math.max(1, nameDeck.length)];

  const currentDrillChoices = useMemo(() => {
    if (!currentDrill) return [];
    const distractors =
      currentDrill.distractors && currentDrill.distractors.length >= 3
        ? currentDrill.distractors.slice(0, 3)
        : nameDrills
            .filter((n) => n.id !== currentDrill.id)
            .slice(0, 3)
            .map((n) => n.reading);
    return shuffleArray([currentDrill.reading, ...distractors]);
  }, [currentDrill, nameDrills]);

  const handleGradeCurrentWord = (grade: SRSGrade) => {
    if (!currentWord) return;
    onGradeWord(currentWord.id, grade);
    setWordFlipped(false);
    setPeekFullWordKanji(false);
    setWordIdx((i) => (i + 1 >= wordDeck.length ? 0 : i + 1));
  };

  const handleGradeCurrentKanji = (grade: SRSGrade) => {
    if (!currentKanji) return;
    onGradeKanji(currentKanji.id, grade);
    setKanjiFlipped(false);
    setKanjiIdx((i) => (i + 1 >= kanjiDeck.length ? 0 : i + 1));
  };

  const submitNameAnswer = (readingAttempt: string) => {
    if (!currentDrill || drillFeedback) return;
    const normalized = romajiToHiragana(readingAttempt).trim();
    const isCorrect = normalized === currentDrill.reading;
    setDrillFeedback({ picked: normalized || readingAttempt, correct: isCorrect });
    onRecordNameDrill(currentDrill.id, currentDrill.requiredKanji, isCorrect);
  };

  const nextNameDrill = () => {
    setDrillFeedback(null);
    setTypedInput('');
    setNameIdx((i) => (i + 1 >= nameDeck.length ? 0 : i + 1));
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
            onClick={() => setStudyTab('kanji')}
            className={`min-h-[40px] rounded-xl text-sm font-semibold transition ${
              studyTab === 'kanji'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Kanji &amp; Names
          </button>
        </div>
      </div>

      {studyTab === 'words' && (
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
                      void speakJapaneseNative(currentWord.kana);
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
                                void speakJapaneseNative(currentWord.exampleJa!);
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
      )}

      {studyTab === 'kanji' && (
        <div className="space-y-4">
          {/* Sub-mode switch: Kanji Flashcards vs Station & Person Names */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setKanjiSubMode('flashcards')}
              className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold border transition ${
                kanjiSubMode === 'flashcards'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-600 border-stone-200'
              }`}
            >
              Kanji Flashcards
            </button>
            <button
              onClick={() => setKanjiSubMode('names')}
              className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                kanjiSubMode === 'names'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-600 border-stone-200'
              }`}
            >
              <Train className="w-3.5 h-3.5" />
              <span>Station &amp; Person Names</span>
            </button>
          </div>

          {kanjiSubMode === 'flashcards' && currentKanji && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['srs', 'Smart SRS'],
                      ['level', 'By Level'],
                      ['random', 'Random'],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      onClick={() => {
                        setKanjiMode(m);
                        setKanjiIdx(0);
                        setKanjiFlipped(false);
                        if (m === 'random') setRandomSeed((s) => s + 1);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        kanjiMode === m
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-stone-600 border-stone-200'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-stone-500">
                  {(kanjiIdx % kanjiDeck.length) + 1}/{kanjiDeck.length}
                </span>
              </div>

              <div
                onClick={() => setKanjiFlipped((f) => !f)}
                className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 min-h-[270px] flex flex-col justify-between cursor-pointer active:scale-[0.99] transition"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                    {currentKanji.jlpt} · {currentKanji.status}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const sample = currentKanji.sampleWords[0] || currentKanji.char;
                      void speakJapaneseNative(sample);
                    }}
                    className="w-10 h-10 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center"
                    aria-label="Hear kanji sample"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-center my-4 space-y-3">
                  <p className="font-jp text-7xl font-bold text-stone-900">
                    {currentKanji.char}
                  </p>

                  {kanjiFlipped && (
                    <div className="pt-3 border-t border-stone-100 space-y-2.5 text-left">
                      <p className="text-center text-lg font-bold text-stone-900">
                        {currentKanji.meanings.join(', ')}
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="bg-stone-50 rounded-xl p-2.5">
                          <span className="font-bold text-stone-400 block text-[10px]">
                            ONYOMI
                          </span>
                          <span className="font-jp text-stone-800 font-medium">
                            {currentKanji.onyomi.join('・') || '—'}
                          </span>
                        </div>
                        <div className="bg-stone-50 rounded-xl p-2.5">
                          <span className="font-bold text-stone-400 block text-[10px]">
                            KUNYOMI
                          </span>
                          <span className="font-jp text-stone-800 font-medium">
                            {currentKanji.kunyomi.join('・') || '—'}
                          </span>
                        </div>
                      </div>
                      {currentKanji.sampleWords.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                          {currentKanji.sampleWords.map((sw, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void speakJapaneseNative(sw);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-jp text-xs font-medium hover:bg-indigo-100"
                            >
                              {sw}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-center text-xs text-stone-400">
                  {kanjiFlipped ? 'Rate recall' : 'Tap card to reveal readings & meaning'}
                </p>
              </div>

              {kanjiFlipped ? (
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    onClick={() => handleGradeCurrentKanji('again')}
                    className="min-h-[48px] rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-sm"
                  >
                    Again
                  </button>
                  <button
                    onClick={() => handleGradeCurrentKanji('good')}
                    className="min-h-[48px] rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold text-sm"
                  >
                    Good
                  </button>
                  <button
                    onClick={() => handleGradeCurrentKanji('easy')}
                    className="min-h-[48px] rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-sm"
                  >
                    Easy
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setKanjiFlipped(true)}
                  className="w-full min-h-[48px] rounded-2xl bg-indigo-700 text-white font-semibold text-sm"
                >
                  Show Readings
                </button>
              )}
            </div>
          )}

          {kanjiSubMode === 'names' && currentDrill && (
            <div className="space-y-4">
              {/* Filter & Input Mode Controls */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['station', 'Stations'],
                      ['person', 'People'],
                    ] as const
                  ).map(([f, lbl]) => (
                    <button
                      key={f}
                      onClick={() => {
                        setNameFilter(f);
                        setNameIdx(0);
                        setDrillFeedback(null);
                        setTypedInput('');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        nameFilter === f
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white text-stone-600 border-stone-200'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => {
                    setAnswerInputMode((m) => (m === 'choices' ? 'type' : 'choices'));
                    setDrillFeedback(null);
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white border border-stone-200 text-stone-600"
                >
                  {answerInputMode === 'choices' ? 'Switch to Typing' : 'Switch to Choices'}
                </button>
              </div>

              {/* Authentic JR Station Signboard or Japanese Nameplate */}
              {currentDrill.kind === 'station' || currentDrill.kind === 'place' ? (
                <div className="bg-white rounded-3xl border-2 border-stone-800 shadow-sm overflow-hidden">
                  <div className="px-4 py-2 bg-stone-100 border-b border-stone-200 flex items-center justify-between text-[11px] font-bold text-stone-600">
                    <span className="flex items-center gap-1">
                      <Train className="w-3.5 h-3.5 text-emerald-700" />
                      <span>STATION SIGN DRILL</span>
                    </span>
                    <span>
                      {(nameIdx % nameDeck.length) + 1}/{nameDeck.length}
                    </span>
                  </div>
                  <div className="py-8 px-4 text-center">
                    <p className="font-jp text-5xl font-bold tracking-wider text-stone-900">
                      {currentDrill.kanji}
                    </p>
                    <p className="text-xs text-stone-400 mt-2">
                      {drillFeedback ? currentDrill.reading : 'Read this station sign'}
                    </p>
                  </div>
                  {/* Classic JR Yamanote green / metro stripe */}
                  <div className="h-3 bg-emerald-600 flex items-center justify-center">
                    <div className="w-8 h-3 bg-stone-900" />
                  </div>
                </div>
              ) : (
                <div className="bg-amber-50/70 rounded-3xl border-2 border-amber-900/20 shadow-sm p-6 text-center space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-900/70">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      <span>JAPANESE NAMEPLATE</span>
                    </span>
                    <span>
                      {(nameIdx % nameDeck.length) + 1}/{nameDeck.length}
                    </span>
                  </div>
                  <div className="py-5">
                    <p className="font-jp text-5xl font-bold tracking-widest text-stone-900">
                      {currentDrill.kanji}
                    </p>
                  </div>
                  <p className="text-xs text-amber-900/60">
                    {drillFeedback ? currentDrill.reading : 'How is this surname read?'}
                  </p>
                </div>
              )}

              {/* Answer Controls */}
              {answerInputMode === 'choices' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {currentDrillChoices.map((choice) => {
                    const isCorrect = choice === currentDrill.reading;
                    const isPicked = drillFeedback?.picked === choice;
                    let cls =
                      'bg-white border-stone-200 text-stone-800 hover:border-indigo-400';

                    if (drillFeedback) {
                      if (isCorrect) {
                        cls = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold';
                      } else if (isPicked && !isCorrect) {
                        cls = 'bg-red-50 border-red-300 text-red-900';
                      } else {
                        cls = 'bg-stone-50 border-stone-200/60 text-stone-400';
                      }
                    }

                    return (
                      <button
                        key={`${currentDrill.id}-${choice}`}
                        type="button"
                        disabled={Boolean(drillFeedback)}
                        onClick={() => submitNameAnswer(choice)}
                        className={`min-h-[52px] rounded-2xl border px-3 py-2 font-jp text-base font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition flex items-center justify-center gap-1.5 ${cls}`}
                      >
                        <span>{choice}</span>
                        {drillFeedback && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {drillFeedback && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (typedInput.trim()) submitNameAnswer(typedInput);
                  }}
                  className="space-y-2.5"
                >
                  <input
                    type="text"
                    disabled={Boolean(drillFeedback)}
                    value={typedInput}
                    onChange={(e) => setTypedInput(e.target.value)}
                    placeholder="Type hiragana or romaji (e.g. shinjuku)"
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-white border border-stone-300 font-jp text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  {typedInput && !drillFeedback && (
                    <p className="text-xs text-stone-500 px-1 font-jp">
                      Preview: {romajiToHiragana(typedInput)}
                    </p>
                  )}
                  {!drillFeedback && (
                    <button
                      type="submit"
                      className="w-full min-h-[46px] rounded-2xl bg-indigo-700 text-white font-semibold text-sm"
                    >
                      Check Reading
                    </button>
                  )}
                </form>
              )}

              {/* Feedback & Per-Kanji Breakdown */}
              {drillFeedback && (
                <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {drillFeedback.correct ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-500" />
                      )}
                      <div>
                        <p className="font-bold text-sm text-stone-900">
                          {drillFeedback.correct
                            ? 'Correct!'
                            : `Correct reading: ${currentDrill.reading}`}
                        </p>
                        <p className="text-xs text-stone-500">{currentDrill.english}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => void speakJapaneseNative(currentDrill.reading)}
                      className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0"
                      aria-label="Hear name"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {currentDrill.requiredKanji.map((ch) => {
                      const kItem = kanji.find((k) => k.char === ch);
                      return (
                        <span
                          key={ch}
                          className={`px-2.5 py-1 rounded-lg text-xs font-jp border ${
                            kItem?.status === 'known'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {ch} {kItem ? `(${kItem.meanings[0]})` : ''}
                        </span>
                      );
                    })}
                  </div>

                  <button
                    onClick={nextNameDrill}
                    className="w-full min-h-[46px] rounded-2xl bg-stone-900 text-white font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>Next Name</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
