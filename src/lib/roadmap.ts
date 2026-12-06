import type { AppDatabaseState } from '../types';

export type RoadmapActionTarget =
  | 'words-srs'
  | 'kanji-flashcards'
  | 'kanji-write'
  | 'kanji-names'
  | 'grammar'
  | 'writing'
  | 'ai-replenish';

export interface RoadmapRequirement {
  label: string;
  current: number;
  target: number;
  done: boolean;
}

export interface RoadmapCheckpoint {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  badge: string;
  status: 'completed' | 'current' | 'upcoming';
  percent: number;
  requirements: RoadmapRequirement[];
  remainingWordsPreview: string[];
  remainingKanjiPreview: string[];
  actionTarget: RoadmapActionTarget;
  actionLabel: string;
}

export interface RoadmapSummary {
  checkpoints: RoadmapCheckpoint[];
  currentCheckpointIndex: number;
  completedCount: number;
  overallN4Percent: number;
  stats: {
    knownWords: number;
    knownKanji: number;
    n4WordsKnown: number;
    n4KanjiKnown: number;
    grammarCompleted: number;
    totalGrammar: number;
    strokePracticedKanji: number;
  };
}

function makeRequirement(
  label: string,
  current: number,
  target: number
): RoadmapRequirement {
  const safeTarget = Math.max(1, target);
  const clampedCurrent = Math.min(current, safeTarget);
  return {
    label,
    current: clampedCurrent,
    target: safeTarget,
    done: current >= safeTarget,
  };
}

function calcPercent(reqs: RoadmapRequirement[]): number {
  if (reqs.length === 0) return 0;
  const sum = reqs.reduce((acc, r) => acc + Math.min(1, r.current / r.target), 0);
  return Math.round((sum / reqs.length) * 100);
}

export function computeRoadmapCheckpoints(
  state: AppDatabaseState
): RoadmapSummary {
  const n5WordsByTier = (tier: number) =>
    state.words.filter((w) => w.jlpt === 'N5' && w.tier === tier);
  const n5KanjiByTier = (tier: number) =>
    state.kanji.filter((k) => k.jlpt === 'N5' && k.tier === tier);

  const knownCount = <T extends { status: string }>(items: T[]) =>
    items.filter((i) => i.status === 'known').length;

  const t1Words = n5WordsByTier(1);
  const t1Kanji = n5KanjiByTier(1);
  const t2Words = n5WordsByTier(2);
  const t2Kanji = n5KanjiByTier(2);
  const t3Words = n5WordsByTier(3);
  const t3Kanji = n5KanjiByTier(3);
  const t4Words = n5WordsByTier(4);
  const t4Kanji = n5KanjiByTier(4);

  const n4Words = state.words.filter((w) => w.jlpt === 'N4');
  const n4Kanji = state.kanji.filter((k) => k.jlpt === 'N4');
  const bridgeN4Words = n4Words.filter((w) => w.source === 'seed');
  const bridgeN4Kanji = n4Kanji.filter((k) => k.source === 'seed');

  const n5Grammar = state.grammar.filter((g) => g.jlpt === 'N5');
  const n4Grammar = state.grammar.filter((g) => g.jlpt === 'N4');
  const completedN5Grammar = n5Grammar.filter((g) => g.completed).length;
  const completedN4Grammar = n4Grammar.filter((g) => g.completed).length;

  const masteredNameDrills = state.nameDrills.filter(
    (n) => (n.correctCount ?? 0) >= 1
  ).length;
  const writingSubmissions = Object.values(state.weeklyWritings).filter(
    (w) => Boolean(w.submittedAt || w.grade || (w.submissionText && w.submissionText.trim().length > 0))
  ).length;
  const strokePracticedKanji = state.kanji.filter(
    (k) => (k.strokePracticedCount ?? 0) >= 1
  ).length;

  const rawSpecs: Array<{
    id: string;
    title: string;
    subtitle: string;
    badge: string;
    requirements: RoadmapRequirement[];
    remainingWordsPreview: string[];
    remainingKanjiPreview: string[];
    actionTarget: RoadmapActionTarget;
    actionLabel: string;
  }> = [
    {
      id: 'cp_n5_tier1',
      title: 'Survival Essentials',
      subtitle: 'Numbers, days of the week, pronouns & core nouns',
      badge: 'N5 · Stage 1',
      requirements: [
        makeRequirement('Tier 1 N5 Words', knownCount(t1Words), Math.ceil(t1Words.length * 0.8)),
        makeRequirement('Tier 1 N5 Kanji', knownCount(t1Kanji), Math.ceil(t1Kanji.length * 0.8)),
      ],
      remainingWordsPreview: t1Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: t1Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: 'words-srs',
      actionLabel: 'Study Survival Words',
    },
    {
      id: 'cp_n5_tier2',
      title: 'Everyday Life & Time',
      subtitle: 'Clock, school, family & basic spatial directions',
      badge: 'N5 · Stage 2',
      requirements: [
        makeRequirement('Tier 2 N5 Words', knownCount(t2Words), Math.ceil(t2Words.length * 0.8)),
        makeRequirement('Tier 2 N5 Kanji', knownCount(t2Kanji), Math.ceil(t2Kanji.length * 0.8)),
      ],
      remainingWordsPreview: t2Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: t2Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: 'kanji-flashcards',
      actionLabel: 'Review Time & Family Kanji',
    },
    {
      id: 'cp_n5_tier3',
      title: 'Actions & Transit',
      subtitle: 'Core N5 verbs, stations & real-world nameplates',
      badge: 'N5 · Stage 3',
      requirements: [
        makeRequirement('Tier 3 N5 Words', knownCount(t3Words), Math.ceil(t3Words.length * 0.8)),
        makeRequirement('Tier 3 N5 Kanji', knownCount(t3Kanji), Math.ceil(t3Kanji.length * 0.8)),
        makeRequirement('Station & Name Drills', masteredNameDrills, 5),
      ],
      remainingWordsPreview: t3Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: t3Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: 'kanji-names',
      actionLabel: 'Practice Station & Name Drills',
    },
    {
      id: 'cp_n5_complete',
      title: 'N5 Core Grammar & Mastery',
      subtitle: 'Finish N5 places, weather & essential grammar rules',
      badge: 'N5 Complete',
      requirements: [
        makeRequirement('Tier 4 N5 Words', knownCount(t4Words), Math.ceil(t4Words.length * 0.8)),
        makeRequirement('Tier 4 N5 Kanji', knownCount(t4Kanji), Math.ceil(t4Kanji.length * 0.8)),
        makeRequirement('N5 Grammar Patterns', completedN5Grammar, Math.min(3, Math.max(1, n5Grammar.length))),
      ],
      remainingWordsPreview: t4Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: t4Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: 'grammar',
      actionLabel: 'Practice N5 Grammar',
    },
    {
      id: 'cp_n4_bridge',
      title: 'N4 Bridge: Towns & Stations',
      subtitle: 'Step into N4 colors, cities, Tokyo stations & surnames',
      badge: 'N5 → N4',
      requirements: [
        makeRequirement('Bridge N4 Words', knownCount(bridgeN4Words), Math.max(8, Math.ceil(bridgeN4Words.length * 0.75))),
        makeRequirement('Bridge N4 Kanji', knownCount(bridgeN4Kanji), Math.max(15, Math.ceil(bridgeN4Kanji.length * 0.75))),
        makeRequirement('Station & Name Drills', masteredNameDrills, 10),
      ],
      remainingWordsPreview: bridgeN4Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: bridgeN4Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: 'kanji-names',
      actionLabel: 'Drill Tokyo Stations & Names',
    },
    {
      id: 'cp_n4_grammar',
      title: 'N4 Grammar & Weekly Writing',
      subtitle: 'Express capability, advice & write natural paragraphs',
      badge: 'N4 · Stage 2',
      requirements: [
        makeRequirement('N4 Grammar Patterns', completedN4Grammar, Math.max(2, n4Grammar.length)),
        makeRequirement('Weekly Writing Tasks', writingSubmissions, 1),
      ],
      remainingWordsPreview: [],
      remainingKanjiPreview: [],
      actionTarget: 'grammar',
      actionLabel: 'Practice N4 Grammar',
    },
    {
      id: 'cp_n4_builder',
      title: 'N4 Expansion & Kanji Writing',
      subtitle: 'Grow AI-supplied N4 vocabulary & practice stroke order',
      badge: 'N4 · Stage 3',
      requirements: [
        makeRequirement('Total N4 Words Known', knownCount(n4Words), 35),
        makeRequirement('Total N4 Kanji Known', knownCount(n4Kanji), 30),
        makeRequirement('Kanji Stroke Practice', strokePracticedKanji, 10),
      ],
      remainingWordsPreview: n4Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: n4Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: 'kanji-write',
      actionLabel: 'Practice Kanji Strokes',
    },
    {
      id: 'cp_n4_ready',
      title: 'JLPT N4 Ready',
      subtitle: '80%+ mastery across an expanded N4 word & kanji bank',
      badge: 'N4 Summit',
      requirements: [
        makeRequirement('N4 Words Known', knownCount(n4Words), 50),
        makeRequirement('N4 Kanji Known', knownCount(n4Kanji), 40),
        makeRequirement('Total Kanji Written', strokePracticedKanji, 20),
      ],
      remainingWordsPreview: n4Words.filter((w) => w.status !== 'known').slice(0, 4).map((w) => w.kanjiForm),
      remainingKanjiPreview: n4Kanji.filter((k) => k.status !== 'known').slice(0, 6).map((k) => k.char),
      actionTarget: n4Words.length < 50 || n4Kanji.length < 40 ? 'ai-replenish' : 'words-srs',
      actionLabel:
        n4Words.length < 50 || n4Kanji.length < 40
          ? 'Replenish N4 Pack with AI'
          : 'Review N4 Flashcards',
    },
  ];

  let foundCurrent = false;
  let currentCheckpointIndex = rawSpecs.length - 1;

  const checkpoints: RoadmapCheckpoint[] = rawSpecs.map((spec, idx) => {
    const allDone =
      spec.requirements.length > 0 && spec.requirements.every((r) => r.done);
    let status: RoadmapCheckpoint['status'];
    if (allDone) {
      status = 'completed';
    } else if (!foundCurrent) {
      foundCurrent = true;
      currentCheckpointIndex = idx;
      status = 'current';
    } else {
      status = 'upcoming';
    }

    return {
      ...spec,
      order: idx + 1,
      status,
      percent: calcPercent(spec.requirements),
    };
  });

  const completedCount = checkpoints.filter((c) => c.status === 'completed').length;
  const overallN4Percent = Math.round(
    checkpoints.reduce((acc, c) => acc + c.percent, 0) / checkpoints.length
  );

  return {
    checkpoints,
    currentCheckpointIndex,
    completedCount,
    overallN4Percent,
    stats: {
      knownWords: knownCount(state.words),
      knownKanji: knownCount(state.kanji),
      n4WordsKnown: knownCount(n4Words),
      n4KanjiKnown: knownCount(n4Kanji),
      grammarCompleted: state.grammar.filter((g) => g.completed).length,
      totalGrammar: state.grammar.length,
      strokePracticedKanji,
    },
  };
}
