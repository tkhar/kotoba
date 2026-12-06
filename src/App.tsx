import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck2, Layers, Library, Map as MapIcon, PenTool } from 'lucide-react';
import { BankView } from './components/BankView';
import { KanjiView, type KanjiSubMode } from './components/KanjiView';
import { ListeningSession } from './components/ListeningSession';
import { OnboardingCalibration } from './components/OnboardingCalibration';
import { ReadingSession } from './components/ReadingSession';
import { RoadmapView } from './components/RoadmapView';
import { SettingsModal } from './components/SettingsModal';
import { StudyView } from './components/StudyView';
import { TodayView } from './components/TodayView';
import { WritingSession } from './components/WritingSession';
import { createSeedKanji } from './data/n5Kanji';
import { createSeedWords } from './data/n5Words';
import {
  applyCalibrationResults,
  createStarterDailyListening,
  createStarterDailyReading,
  createStarterWeeklyWriting,
} from './data/starterContent';
import {
  createBackupPayload,
  loadAppState,
  parseBackupPayload,
  resetAppState,
  saveAppState,
} from './db/storage';
import {
  getLocalDateKey,
  getLocalIsoWeekKey,
  getPreviousLocalDateKey,
} from './lib/dateUtils';
import { computeRoadmapCheckpoints, type RoadmapActionTarget } from './lib/roadmap';
import { computeJlptProgress, createInitialSRS, createKnownSRS, reviewSRS } from './lib/srs';
import {
  generateDailyAiPack,
  gradeWeeklyWriting,
  speakWithPreferredVoice,
  synthesizeDialogueSpeech,
} from './services/gemini';
import type {
  AppDatabaseState,
  CalibrationSummary,
  ItemStatus,
  JLPTLevel,
  KanjiItem,
  SRSGrade,
  UserSettings,
  WordItem,
} from './types';

type MainTab = 'today' | 'roadmap' | 'kanji' | 'words' | 'bank';
type ActiveSession = null | 'reading' | 'listening' | 'writing';

export function App() {
  const [state, setState] = useState<AppDatabaseState | null>(null);
  const [tab, setTab] = useState<MainTab>('today');
  const [kanjiSubMode, setKanjiSubMode] = useState<KanjiSubMode>('write');
  const [wordsSubMode, setWordsSubMode] = useState<'words' | 'grammar'>('words');
  const [session, setSession] = useState<ActiveSession>(null);
  const [showSettings, setShowSettings] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [ttsWarning, setTtsWarning] = useState<string | null>(null);

  const autoSyncedDateRef = useRef<string | null>(null);

  const todayKey = getLocalDateKey();
  const weekKey = getLocalIsoWeekKey();

  useEffect(() => {
    void loadAppState().then((loaded) => {
      const knownKanjiSet = new Set(
        loaded.kanji.filter((k) => k.status === 'known').map((k) => k.char)
      );
      const nextReadings = { ...loaded.dailyReadings };
      const nextListenings = { ...loaded.dailyListenings };
      const nextWritings = { ...loaded.weeklyWritings };

      if (!nextReadings[todayKey]) {
        nextReadings[todayKey] = createStarterDailyReading(todayKey, knownKanjiSet);
      }
      if (!nextListenings[todayKey]) {
        nextListenings[todayKey] = createStarterDailyListening(todayKey);
      }
      if (!nextWritings[weekKey]) {
        nextWritings[weekKey] = createStarterWeeklyWriting(weekKey);
      }

      setState({
        ...loaded,
        dailyReadings: nextReadings,
        dailyListenings: nextListenings,
        weeklyWritings: nextWritings,
      });
    });
  }, [todayKey, weekKey]);

  const updateState = (updater: (prev: AppDatabaseState) => AppDatabaseState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      void saveAppState(next);
      return next;
    });
  };

  // Optional automatic daily AI pack sync once per new day when an API key is saved
  useEffect(() => {
    if (!state || !state.onboardingCompleted) return;
    const hasKey = Boolean(state.settings.geminiApiKey.trim());
    if (
      hasKey &&
      state.lastAiSyncDate !== todayKey &&
      autoSyncedDateRef.current !== todayKey &&
      !isSyncing
    ) {
      autoSyncedDateRef.current = todayKey;
      void handleSyncDailyAi(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.onboardingCompleted, state?.settings.geminiApiKey, state?.lastAiSyncDate, todayKey]);

  const progress = useMemo(() => {
    if (!state) return null;
    return computeJlptProgress(state.words, state.kanji);
  }, [state]);

  const roadmapSummary = useMemo(() => {
    if (!state) return null;
    return computeRoadmapCheckpoints(state);
  }, [state]);

  const dueCardsCount = useMemo(() => {
    if (!state) return 0;
    const now = Date.now();
    const dueWords = state.words.filter(
      (w) => w.status === 'learning' || (w.status === 'known' && w.srs.nextReviewAt <= now)
    ).length;
    const dueKanji = state.kanji.filter(
      (k) => k.status === 'learning' || (k.status === 'known' && k.srs.nextReviewAt <= now)
    ).length;
    return dueWords + dueKanji;
  }, [state]);

  const applyStreakForToday = (prev: AppDatabaseState): Partial<AppDatabaseState> => {
    if (prev.lastCompletedDate === todayKey) {
      return {};
    }
    const yesterday = getPreviousLocalDateKey(todayKey);
    const nextStreak = prev.lastCompletedDate === yesterday ? prev.streak + 1 : 1;
    return {
      streak: nextStreak,
      lastCompletedDate: todayKey,
    };
  };

  const handleCalibrationComplete = (
    answers: Record<string, number | null>,
    optionalApiKey?: string
  ): CalibrationSummary => {
    const now = Date.now();
    const seedWords = createSeedWords(now);
    const seedKanji = createSeedKanji(now);
    const result = applyCalibrationResults(seedWords, seedKanji, answers, now);
    const knownKanjiSet = new Set(
      result.kanji.filter((k) => k.status === 'known').map((k) => k.char)
    );
    const nextProgress = computeJlptProgress(result.words, result.kanji);

    updateState((prev) => ({
      ...prev,
      activeJlpt: nextProgress.activeLevel,
      calibrationSummary: result.summary,
      words: result.words,
      kanji: result.kanji,
      dailyReadings: {
        ...prev.dailyReadings,
        [todayKey]: createStarterDailyReading(todayKey, knownKanjiSet),
      },
      settings: optionalApiKey
        ? { ...prev.settings, geminiApiKey: optionalApiKey }
        : prev.settings,
    }));

    return result.summary;
  };

  const handleSyncDailyAi = async (
    forceNew = false,
    extra?: { replenishOnly?: boolean; forceWeekly?: boolean }
  ) => {
    if (!state || isSyncing) return;
    setIsSyncing(true);
    setSyncError(null);
    setTtsWarning(null);
    try {
      const res = await generateDailyAiPack(state, {
        forceNew,
        replenishOnly: extra?.replenishOnly,
        forceWeekly: extra?.forceWeekly,
        dateKey: todayKey,
        weekKey,
      });
      if (res.ttsWarning) {
        setTtsWarning(res.ttsWarning);
      }
      updateState(() => res.updatedState);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleGradeWord = (wordId: string, grade: SRSGrade) => {
    updateState((prev) => {
      const nextWords = prev.words.map((w) => {
        if (w.id !== wordId) return w;
        const { srs, status } = reviewSRS(w.srs, w.status, grade);
        return { ...w, srs, status };
      });
      return {
        ...prev,
        words: nextWords,
        activeJlpt: computeJlptProgress(nextWords, prev.kanji).activeLevel,
      };
    });
  };

  const handleGradeKanji = (kanjiId: string, grade: SRSGrade) => {
    updateState((prev) => {
      const nextKanji = prev.kanji.map((k) => {
        if (k.id !== kanjiId) return k;
        const { srs, status } = reviewSRS(k.srs, k.status, grade);
        return { ...k, srs, status };
      });
      return {
        ...prev,
        kanji: nextKanji,
        activeJlpt: computeJlptProgress(prev.words, nextKanji).activeLevel,
      };
    });
  };

  const handleRecordKanjiStrokePractice = (kanjiId: string) => {
    updateState((prev) => ({
      ...prev,
      kanji: prev.kanji.map((k) =>
        k.id === kanjiId
          ? {
              ...k,
              strokePracticedCount: (k.strokePracticedCount ?? 0) + 1,
              status: k.status === 'unseen' ? 'learning' : k.status,
            }
          : k
      ),
    }));
  };

  const handleSpeak = (text: string, rate?: number) => {
    if (!state) return;
    void speakWithPreferredVoice(text, {
      apiKey: state.settings.geminiApiKey,
      ttsModel: state.settings.ttsModel,
      ttsVoice: state.settings.ttsVoice,
      preferGeminiVoice: state.settings.preferGeminiVoice,
      rate,
    });
  };

  const handleRoadmapAction = (target: RoadmapActionTarget) => {
    setSession(null);
    if (target === 'words-srs') {
      setWordsSubMode('words');
      setTab('words');
    } else if (target === 'grammar') {
      setWordsSubMode('grammar');
      setTab('words');
    } else if (target === 'kanji-flashcards') {
      setKanjiSubMode('flashcards');
      setTab('kanji');
    } else if (target === 'kanji-write') {
      setKanjiSubMode('write');
      setTab('kanji');
    } else if (target === 'kanji-names') {
      setKanjiSubMode('names');
      setTab('kanji');
    } else if (target === 'writing') {
      setSession('writing');
    } else if (target === 'ai-replenish') {
      setTab('bank');
      void handleSyncDailyAi(false, { replenishOnly: true });
    }
  };

  const handleRecordNameDrill = (
    drillId: string,
    requiredKanji: string[],
    wasCorrect: boolean
  ) => {
    const grade: SRSGrade = wasCorrect ? 'good' : 'again';
    updateState((prev) => {
      const nextDrills = prev.nameDrills.map((d) =>
        d.id === drillId
          ? {
              ...d,
              attempts: (d.attempts ?? 0) + 1,
              correctCount: (d.correctCount ?? 0) + (wasCorrect ? 1 : 0),
            }
          : d
      );
      const nextKanji = prev.kanji.map((k) => {
        if (!requiredKanji.includes(k.char)) return k;
        const { srs, status } = reviewSRS(k.srs, k.status, grade);
        return { ...k, srs, status };
      });
      return {
        ...prev,
        nameDrills: nextDrills,
        kanji: nextKanji,
        activeJlpt: computeJlptProgress(prev.words, nextKanji).activeLevel,
      };
    });
  };

  const handleChangeWordStatus = (id: string, status: ItemStatus) => {
    updateState((prev) => {
      const nextWords = prev.words.map((w) =>
        w.id === id
          ? {
              ...w,
              status,
              srs: status === 'known' ? createKnownSRS() : createInitialSRS(),
            }
          : w
      );
      return {
        ...prev,
        words: nextWords,
        activeJlpt: computeJlptProgress(nextWords, prev.kanji).activeLevel,
      };
    });
  };

  const handleChangeKanjiStatus = (id: string, status: ItemStatus) => {
    updateState((prev) => {
      const nextKanji = prev.kanji.map((k) =>
        k.id === id
          ? {
              ...k,
              status,
              srs: status === 'known' ? createKnownSRS() : createInitialSRS(),
            }
          : k
      );
      return {
        ...prev,
        kanji: nextKanji,
        activeJlpt: computeJlptProgress(prev.words, nextKanji).activeLevel,
      };
    });
  };

  const handleAddWord = (input: {
    kanjiForm: string;
    kana: string;
    meaning: string;
    pos: string;
    jlpt: JLPTLevel;
  }) => {
    const now = Date.now();
    const newWord: WordItem = {
      id: `w_user_${now}`,
      kanjiForm: input.kanjiForm,
      kana: input.kana,
      segments: [{ text: input.kanjiForm, reading: input.kana }],
      meaning: input.meaning,
      pos: input.pos,
      jlpt: input.jlpt,
      status: 'learning',
      srs: createInitialSRS(now),
      addedAt: now,
      source: 'user',
    };
    updateState((prev) => ({
      ...prev,
      words: [newWord, ...prev.words],
    }));
  };

  const handleAddKanji = (input: {
    char: string;
    meanings: string[];
    onyomi: string[];
    kunyomi: string[];
    jlpt: JLPTLevel;
  }) => {
    const now = Date.now();
    const newKanji: KanjiItem = {
      id: `kanji_user_${now}`,
      char: input.char,
      meanings: input.meanings,
      onyomi: input.onyomi,
      kunyomi: input.kunyomi,
      sampleWords: [],
      jlpt: input.jlpt,
      status: 'learning',
      srs: createInitialSRS(now),
      addedAt: now,
      source: 'user',
    };
    updateState((prev) => ({
      ...prev,
      kanji: [newKanji, ...prev.kanji],
    }));
  };

  const handleExportBackup = async (includeApiKey: boolean) => {
    if (!state) return;
    const json = createBackupPayload(state, includeApiKey);
    const filename = `kotoba-backup-${todayKey}.json`;
    const blob = new Blob([json], { type: 'application/json' });

    try {
      const file = new File([blob], filename, { type: 'application/json' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: 'Kotoba Japanese Backup',
        });
        return;
      }
    } catch {
      // Fall back to anchor download if share cancelled or unsupported
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (rawJson: string) => {
    const currentKey = state?.settings.geminiApiKey;
    const restored = parseBackupPayload(rawJson, currentKey);
    updateState(() => restored);
  };

  if (!state || !progress || !roadmapSummary) {
    return (
      <div className="min-h-screen bg-washi flex items-center justify-center text-sm text-stone-500">
        Loading Kotoba...
      </div>
    );
  }

  if (!state.onboardingCompleted) {
    return (
      <OnboardingCalibration
        onComplete={handleCalibrationComplete}
        onFinishToApp={() => {
          updateState((prev) => ({ ...prev, onboardingCompleted: true }));
        }}
      />
    );
  }

  const readingTask = state.dailyReadings[todayKey];
  const listeningTask = state.dailyListenings[todayKey];
  const weeklyWriting = state.weeklyWritings[weekKey];
  const pastWritings = Object.values(state.weeklyWritings).filter(
    (w) => w.weekKey !== weekKey
  );
  const weeklyGrammar = state.grammar.filter((g) => g.weekKey === weekKey);
  const hasApiKey = Boolean(state.settings.geminiApiKey.trim());
  const preferGeminiVoice = state.settings.preferGeminiVoice ?? true;

  return (
    <div className="min-h-screen bg-washi text-sumi flex flex-col max-w-lg mx-auto pt-safe">
      <main className="flex-1 px-4 pt-3 pb-24">
        {session === 'reading' && readingTask ? (
          <ReadingSession
            task={readingTask}
            defaultFurigana={state.settings.showFuriganaDefault}
            onSpeak={handleSpeak}
            onBack={() => setSession(null)}
            onCompleteQuiz={(score, userAnswers) => {
              updateState((prev) => ({
                ...prev,
                ...applyStreakForToday(prev),
                dailyReadings: {
                  ...prev.dailyReadings,
                  [todayKey]: {
                    ...readingTask,
                    completed: true,
                    quizScore: score,
                    userAnswers,
                  },
                },
              }));
            }}
          />
        ) : session === 'listening' && listeningTask ? (
          <ListeningSession
            task={listeningTask}
            hasApiKey={hasApiKey}
            preferGeminiVoice={preferGeminiVoice}
            onSpeak={handleSpeak}
            onGenerateGeminiAudio={async () => {
              const { audioWavDataUrl, speakerVoices } =
                await synthesizeDialogueSpeech(
                  state.settings.geminiApiKey,
                  state.settings.ttsModel,
                  state.settings.ttsVoice,
                  listeningTask.lines
                );
              updateState((prev) => ({
                ...prev,
                dailyListenings: {
                  ...prev.dailyListenings,
                  [todayKey]: {
                    ...prev.dailyListenings[todayKey],
                    audioWavDataUrl,
                    speakerVoices,
                    audioSource: 'gemini-tts',
                  },
                },
              }));
            }}
            onIncrementPlayCount={() => {
              updateState((prev) => ({
                ...prev,
                dailyListenings: {
                  ...prev.dailyListenings,
                  [todayKey]: {
                    ...prev.dailyListenings[todayKey],
                    playCount: (prev.dailyListenings[todayKey]?.playCount ?? 0) + 1,
                  },
                },
              }));
            }}
            onCompleteQuiz={(score, userAnswers) => {
              updateState((prev) => ({
                ...prev,
                ...applyStreakForToday(prev),
                dailyListenings: {
                  ...prev.dailyListenings,
                  [todayKey]: {
                    ...prev.dailyListenings[todayKey],
                    completed: true,
                    quizScore: score,
                    userAnswers,
                  },
                },
              }));
            }}
            onBack={() => setSession(null)}
          />
        ) : session === 'writing' && weeklyWriting ? (
          <WritingSession
            task={weeklyWriting}
            pastTasks={pastWritings}
            grammarList={state.grammar}
            hasApiKey={hasApiKey}
            onSpeak={handleSpeak}
            onSaveDraft={(draft) => {
              updateState((prev) => ({
                ...prev,
                weeklyWritings: {
                  ...prev.weeklyWritings,
                  [weekKey]: {
                    ...prev.weeklyWritings[weekKey],
                    submissionText: draft,
                  },
                },
              }));
            }}
            onSubmitForGrading={async (submissionText) => {
              const grade = await gradeWeeklyWriting(
                state.settings.geminiApiKey,
                state.settings.textModel,
                weeklyWriting,
                submissionText,
                state.activeJlpt
              );
              updateState((prev) => ({
                ...prev,
                ...applyStreakForToday(prev),
                weeklyWritings: {
                  ...prev.weeklyWritings,
                  [weekKey]: {
                    ...prev.weeklyWritings[weekKey],
                    submissionText,
                    submittedAt: Date.now(),
                    grade,
                  },
                },
              }));
            }}
            onOpenSettings={() => setShowSettings(true)}
            onBack={() => setSession(null)}
          />
        ) : tab === 'today' ? (
          <TodayView
            todayKey={todayKey}
            weekKey={weekKey}
            streak={state.streak}
            progress={progress}
            roadmapSummary={roadmapSummary}
            hasApiKey={hasApiKey}
            preferGeminiVoice={preferGeminiVoice}
            lastAiSyncDate={state.lastAiSyncDate}
            isSyncing={isSyncing}
            syncError={syncError}
            ttsWarning={ttsWarning}
            readingTask={readingTask}
            listeningTask={listeningTask}
            weeklyGrammar={weeklyGrammar}
            weeklyWriting={weeklyWriting}
            dueCardsCount={dueCardsCount}
            onSyncDailyAi={(force) => void handleSyncDailyAi(force)}
            onOpenReading={() => setSession('reading')}
            onOpenListening={() => setSession('listening')}
            onOpenWriting={() => setSession('writing')}
            onGoToRoadmap={() => setTab('roadmap')}
            onGoToGrammar={() => {
              setWordsSubMode('grammar');
              setTab('words');
            }}
            onGoToStudy={() => {
              setWordsSubMode('words');
              setTab('words');
            }}
            onOpenSettings={() => setShowSettings(true)}
          />
        ) : tab === 'roadmap' ? (
          <RoadmapView
            summary={roadmapSummary}
            activeJlpt={state.activeJlpt}
            hasApiKey={hasApiKey}
            onNavigateAction={handleRoadmapAction}
          />
        ) : tab === 'kanji' ? (
          <KanjiView
            kanji={state.kanji}
            nameDrills={state.nameDrills}
            activeJlpt={state.activeJlpt}
            initialSubMode={kanjiSubMode}
            onSpeak={handleSpeak}
            onGradeKanji={handleGradeKanji}
            onRecordKanjiStrokePractice={handleRecordKanjiStrokePractice}
            onRecordNameDrill={handleRecordNameDrill}
          />
        ) : tab === 'words' ? (
          <StudyView
            words={state.words}
            kanji={state.kanji}
            grammar={state.grammar}
            currentWeekKey={weekKey}
            activeJlpt={state.activeJlpt}
            hasApiKey={hasApiKey}
            isSyncing={isSyncing}
            initialSubMode={wordsSubMode}
            onSpeak={handleSpeak}
            onGradeWord={handleGradeWord}
            onGenerateWeeklyGrammar={() =>
              handleSyncDailyAi(false, { forceWeekly: true })
            }
            onCompleteGrammar={(grammarId, score) => {
              updateState((prev) => ({
                ...prev,
                grammar: prev.grammar.map((g) =>
                  g.id === grammarId ? { ...g, completed: true, score } : g
                ),
              }));
            }}
          />
        ) : (
          <BankView
            words={state.words}
            kanji={state.kanji}
            nameDrills={state.nameDrills}
            activeJlpt={state.activeJlpt}
            hasApiKey={hasApiKey}
            isSyncing={isSyncing}
            onSpeak={handleSpeak}
            onChangeWordStatus={handleChangeWordStatus}
            onChangeKanjiStatus={handleChangeKanjiStatus}
            onAddWord={handleAddWord}
            onAddKanji={handleAddKanji}
            onReplenishWithAi={() =>
              handleSyncDailyAi(false, { replenishOnly: true })
            }
          />
        )}
      </main>

      {/* Bottom Tab Navigation (hidden inside focused reading/listening/writing sessions) */}
      {session === null && (
        <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200/80 pb-safe">
          <div className="max-w-lg mx-auto grid grid-cols-5 px-1.5 pt-1.5">
            {(
              [
                ['today', 'Today', CalendarCheck2],
                ['roadmap', 'Roadmap', MapIcon],
                ['kanji', 'Kanji', PenTool],
                ['words', 'Words', Layers],
                ['bank', 'Bank', Library],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition ${
                    active ? 'text-indigo-700' : 'text-stone-400 hover:text-stone-700'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : ''}`} />
                  <span className="text-[11px] font-semibold">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {showSettings && (
        <SettingsModal
          settings={state.settings}
          onSaveSettings={(nextSettings: UserSettings) => {
            updateState((prev) => ({
              ...prev,
              settings: nextSettings,
            }));
          }}
          onExportBackup={(includeKey) => void handleExportBackup(includeKey)}
          onImportBackup={handleImportBackup}
          onRerunCalibration={() => {
            setShowSettings(false);
            setSession(null);
            updateState((prev) => ({ ...prev, onboardingCompleted: false }));
          }}
          onResetAll={() => {
            void resetAppState().then((fresh) => {
              setState(fresh);
              setShowSettings(false);
              setSession(null);
              setTab('today');
            });
          }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
