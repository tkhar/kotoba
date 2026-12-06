import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  PenTool,
  RotateCw,
  Shuffle,
  Train,
  User,
  Volume2,
  XCircle,
} from 'lucide-react';
import { romajiToHiragana } from '../lib/kana';
import { JLPT_ORDER } from '../lib/srs';
import { KanjiStrokePad } from './KanjiStrokePad';
import type { JLPTLevel, KanjiItem, NameExample, SRSGrade } from '../types';

export type KanjiSubMode = 'write' | 'flashcards' | 'names';

interface KanjiViewProps {
  kanji: KanjiItem[];
  nameDrills: NameExample[];
  activeJlpt: JLPTLevel;
  initialSubMode?: KanjiSubMode;
  initialKanjiChar?: string;
  onSpeak: (text: string) => void;
  onGradeKanji: (kanjiId: string, grade: SRSGrade) => void;
  onRecordKanjiStrokePractice: (kanjiId: string) => void;
  onRecordNameDrill: (
    drillId: string,
    requiredKanji: string[],
    wasCorrect: boolean
  ) => void;
}

type DeckFilterMode = 'srs' | 'level' | 'random';
type NameFilter = 'all' | 'station' | 'person';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const KanjiView: React.FC<KanjiViewProps> = ({
  kanji,
  nameDrills,
  activeJlpt,
  initialSubMode = 'write',
  initialKanjiChar,
  onSpeak,
  onGradeKanji,
  onRecordKanjiStrokePractice,
  onRecordNameDrill,
}) => {
  const [subMode, setSubMode] = useState<KanjiSubMode>(initialSubMode);
  const [deckMode, setDeckMode] = useState<DeckFilterMode>('srs');
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel>(activeJlpt);
  const [randomSeed, setRandomSeed] = useState(1);

  // Write mode state
  const [writeIdx, setWriteIdx] = useState(0);
  const [memoryMode, setMemoryMode] = useState(false);

  // Flashcards state
  const [flashIdx, setFlashIdx] = useState(0);
  const [kanjiFlipped, setKanjiFlipped] = useState(false);

  // Name Drill state
  const [nameFilter, setNameFilter] = useState<NameFilter>('all');
  const [nameIdx, setNameIdx] = useState(0);
  const [answerInputMode, setAnswerInputMode] = useState<'choices' | 'type'>('choices');
  const [typedInput, setTypedInput] = useState('');
  const [drillFeedback, setDrillFeedback] = useState<{
    picked: string;
    correct: boolean;
  } | null>(null);

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  const kanjiDeck = useMemo(() => {
    const now = Date.now();
    if (deckMode === 'srs') {
      const due = kanji.filter(
        (k) =>
          k.status === 'learning' ||
          (k.status === 'known' && k.srs.nextReviewAt <= now)
      );
      if (due.length > 0) return due.slice(0, 20);
      const unseen = kanji.filter((k) => k.status === 'unseen');
      return (unseen.length > 0 ? unseen : kanji).slice(0, 20);
    }
    if (deckMode === 'level') {
      const lvl = kanji.filter((k) => k.jlpt === selectedLevel);
      return lvl.length > 0 ? lvl : kanji.slice(0, 20);
    }
    void randomSeed;
    return shuffleArray(kanji).slice(0, 12);
  }, [kanji, deckMode, selectedLevel, randomSeed]);

  // If deep-linked to a specific kanji character, jump to it
  useEffect(() => {
    if (!initialKanjiChar) return;
    const idxInDeck = kanjiDeck.findIndex((k) => k.char === initialKanjiChar);
    if (idxInDeck >= 0) {
      setWriteIdx(idxInDeck);
      setFlashIdx(idxInDeck);
    }
  }, [initialKanjiChar, kanjiDeck]);

  const currentWriteKanji =
    kanjiDeck[writeIdx % Math.max(1, kanjiDeck.length)] ?? kanji[0];
  const currentFlashKanji =
    kanjiDeck[flashIdx % Math.max(1, kanjiDeck.length)] ?? kanji[0];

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

  const handleGradeFlash = (grade: SRSGrade) => {
    if (!currentFlashKanji) return;
    onGradeKanji(currentFlashKanji.id, grade);
    setKanjiFlipped(false);
    setFlashIdx((i) => (i + 1 >= kanjiDeck.length ? 0 : i + 1));
  };

  const handleGradeWrite = (grade: SRSGrade) => {
    if (!currentWriteKanji) return;
    onGradeKanji(currentWriteKanji.id, grade);
    setWriteIdx((i) => (i + 1 >= kanjiDeck.length ? 0 : i + 1));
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

  return (
    <div className="space-y-4 pb-6">
      {/* Header & 3-Way Segmented Switch */}
      <div className="pt-1 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-stone-900">Kanji Studio</h1>
            <p className="text-xs text-stone-500">
              Stroke order writing, separate flashcards &amp; station names
            </p>
          </div>
          <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-full">
            {kanji.filter((k) => k.status === 'known').length}/{kanji.length} known
          </span>
        </div>

        <div className="bg-stone-200/70 p-1 rounded-2xl grid grid-cols-3 gap-1">
          {(
            [
              ['write', 'Write (Strokes)'],
              ['flashcards', 'Flashcards'],
              ['names', 'Names'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => setSubMode(mode)}
              className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
                subMode === mode
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Shared Deck Selector for Write & Flashcards */}
      {(subMode === 'write' || subMode === 'flashcards') && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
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
                  setDeckMode(m);
                  setWriteIdx(0);
                  setFlashIdx(0);
                  setKanjiFlipped(false);
                  if (m === 'random') setRandomSeed((s) => s + 1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1 ${
                  deckMode === m
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-white text-stone-600 border-stone-200'
                }`}
              >
                {m === 'random' && <Shuffle className="w-3 h-3" />}
                <span>{lbl}</span>
              </button>
            ))}
          </div>

          {deckMode === 'level' && (
            <select
              value={selectedLevel}
              onChange={(e) => {
                setSelectedLevel(e.target.value as JLPTLevel);
                setWriteIdx(0);
                setFlashIdx(0);
                setKanjiFlipped(false);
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
      )}

      {/* WRITE (STROKES) SUB-TAB */}
      {subMode === 'write' && currentWriteKanji && (
        <div className="space-y-4">
          {/* Quick Kanji Picker Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {kanjiDeck.map((k, idx) => {
              const active = idx === writeIdx % kanjiDeck.length;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setWriteIdx(idx)}
                  className={`w-10 h-10 rounded-xl font-jp text-lg font-bold shrink-0 border transition relative ${
                    active
                      ? 'bg-indigo-700 text-white border-indigo-700 shadow-sm'
                      : 'bg-white text-stone-800 border-stone-200 hover:border-indigo-300'
                  }`}
                >
                  {k.char}
                  {(k.strokePracticedCount ?? 0) > 0 && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full absolute top-1 right-1 ${
                        active ? 'bg-emerald-300' : 'bg-emerald-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Meaning & Readings Header Card */}
          <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                {!memoryMode ? (
                  <div className="w-12 h-12 rounded-2xl bg-stone-50 border border-stone-200 flex items-center justify-center font-jp text-3xl font-bold text-stone-900 shrink-0">
                    {currentWriteKanji.char}
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-xs font-bold text-indigo-700 shrink-0">
                    ?
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                      {currentWriteKanji.jlpt} · {currentWriteKanji.status}
                    </span>
                    {(currentWriteKanji.strokePracticedCount ?? 0) > 0 && (
                      <span className="text-[10px] font-semibold text-emerald-700">
                        Written {currentWriteKanji.strokePracticedCount}×
                      </span>
                    )}
                  </div>
                  <p className="font-bold text-base text-stone-900">
                    {currentWriteKanji.meanings.join(', ')}
                  </p>
                  <p className="font-jp text-xs text-stone-500">
                    {[...currentWriteKanji.onyomi, ...currentWriteKanji.kunyomi].join('・')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMemoryMode((m) => !m)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1 ${
                    memoryMode
                      ? 'bg-indigo-700 text-white border-indigo-700'
                      : 'bg-white text-stone-600 border-stone-200'
                  }`}
                  title="Hide character to test recall from memory"
                >
                  {memoryMode ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                  <span>Memory</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSpeak(currentWriteKanji.sampleWords[0] || currentWriteKanji.char)
                  }
                  className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center"
                  aria-label="Hear kanji sample"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <KanjiStrokePad
              char={currentWriteKanji.char}
              onPracticeCompleted={() =>
                onRecordKanjiStrokePractice(currentWriteKanji.id)
              }
            />
          </div>

          {/* Rate & Advance */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              onClick={() => handleGradeWrite('again')}
              className="min-h-[46px] rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-semibold text-sm transition"
            >
              Again
            </button>
            <button
              onClick={() => handleGradeWrite('good')}
              className="min-h-[46px] rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-semibold text-sm transition"
            >
              Good
            </button>
            <button
              onClick={() => handleGradeWrite('easy')}
              className="min-h-[46px] rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-semibold text-sm transition"
            >
              Easy
            </button>
          </div>
        </div>
      )}

      {/* FLASHCARDS SUB-TAB */}
      {subMode === 'flashcards' && currentFlashKanji && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-stone-500 px-1">
            <span>
              Card {(flashIdx % kanjiDeck.length) + 1} of {kanjiDeck.length}
            </span>
            <button
              type="button"
              onClick={() => {
                setWriteIdx(flashIdx);
                setSubMode('write');
              }}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Practice Writing →</span>
            </button>
          </div>

          <div
            onClick={() => setKanjiFlipped((f) => !f)}
            className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-6 min-h-[270px] flex flex-col justify-between cursor-pointer active:scale-[0.99] transition"
          >
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                {currentFlashKanji.jlpt} · {currentFlashKanji.status}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const sample =
                    currentFlashKanji.sampleWords[0] || currentFlashKanji.char;
                  onSpeak(sample);
                }}
                className="w-10 h-10 rounded-xl bg-stone-100 text-stone-700 flex items-center justify-center"
                aria-label="Hear kanji sample"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center my-4 space-y-3">
              <p className="font-jp text-7xl font-bold text-stone-900">
                {currentFlashKanji.char}
              </p>

              {kanjiFlipped && (
                <div className="pt-3 border-t border-stone-100 space-y-2.5 text-left">
                  <p className="text-center text-lg font-bold text-stone-900">
                    {currentFlashKanji.meanings.join(', ')}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-stone-50 rounded-xl p-2.5">
                      <span className="font-bold text-stone-400 block text-[10px]">
                        ONYOMI
                      </span>
                      <span className="font-jp text-stone-800 font-medium">
                        {currentFlashKanji.onyomi.join('・') || '—'}
                      </span>
                    </div>
                    <div className="bg-stone-50 rounded-xl p-2.5">
                      <span className="font-bold text-stone-400 block text-[10px]">
                        KUNYOMI
                      </span>
                      <span className="font-jp text-stone-800 font-medium">
                        {currentFlashKanji.kunyomi.join('・') || '—'}
                      </span>
                    </div>
                  </div>
                  {currentFlashKanji.sampleWords.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                      {currentFlashKanji.sampleWords.map((sw, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSpeak(sw);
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
                onClick={() => handleGradeFlash('again')}
                className="min-h-[48px] rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-sm"
              >
                Again
              </button>
              <button
                onClick={() => handleGradeFlash('good')}
                className="min-h-[48px] rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold text-sm"
              >
                Good
              </button>
              <button
                onClick={() => handleGradeFlash('easy')}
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

      {/* NAMES DRILL SUB-TAB */}
      {subMode === 'names' && currentDrill && (
        <div className="space-y-4">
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
                  onClick={() => onSpeak(currentDrill.reading)}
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
  );
};
