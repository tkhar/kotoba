import type { AppDatabaseState, JLPTLevel } from '../types';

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
  jlpt: JLPTLevel;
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
  allCheckpoints: RoadmapCheckpoint[];
  currentCheckpointIndex: number;
  completedCount: number;
  targetJlpt: JLPTLevel;
  targetPercent: number;
  overallN4Percent: number;
  unlockedLevels: JLPTLevel[];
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

interface RawCheckpointSpec {
  id: string;
  jlpt: JLPTLevel;
  title: string;
  subtitle: string;
  badge: string;
  requirements: RoadmapRequirement[];
  remainingWordsPreview: string[];
  remainingKanjiPreview: string[];
  actionTarget: RoadmapActionTarget;
  actionLabel: string;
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

function knownCount<T extends { status: string }>(items: T[]): number {
  return items.filter((i) => i.status === 'known').length;
}

const HIGHER_LEVEL_BLUEPRINTS: Record<
  'N3' | 'N2' | 'N1',
  {
    foundations: { words: number; kanji: number; grammar: number; title: string; subtitle: string };
    discourse: { words: number; kanji: number; writings: number; title: string; subtitle: string };
    kanjiFluency: {
      words: number;
      kanji: number;
      strokes: number;
      names?: number;
      title: string;
      subtitle: string;
    };
    summit: { words: number; kanji: number; grammar: number; title: string; subtitle: string };
  }
> = {
  N3: {
    foundations: {
      words: 15,
      kanji: 12,
      grammar: 2,
      title: 'N3 Foundations',
      subtitle: 'Bridge conversational Japanese into intermediate reading',
    },
    discourse: {
      words: 35,
      kanji: 25,
      writings: 3,
      title: 'Reading & Discourse',
      subtitle: 'Follow everyday articles, opinions & longer dialogues',
    },
    kanjiFluency: {
      words: 60,
      kanji: 45,
      strokes: 35,
      names: 15,
      title: 'Kanji & Real-World Names',
      subtitle: 'Read stations, places & multi-kanji compounds confidently',
    },
    summit: {
      words: 90,
      kanji: 65,
      grammar: 6,
      title: 'JLPT N3 Ready',
      subtitle: 'Solid intermediate comprehension across text & audio',
    },
  },
  N2: {
    foundations: {
      words: 25,
      kanji: 20,
      grammar: 2,
      title: 'N2 Core Foundations',
      subtitle: 'News, workplace expressions & formal sentence connectors',
    },
    discourse: {
      words: 55,
      kanji: 40,
      writings: 5,
      title: 'Essays & Comprehension',
      subtitle: 'Express nuance clearly in weekly writing & reading',
    },
    kanjiFluency: {
      words: 90,
      kanji: 70,
      strokes: 60,
      title: 'N2 Kanji Fluency',
      subtitle: 'Write and recognize advanced compound kanji smoothly',
    },
    summit: {
      words: 130,
      kanji: 100,
      grammar: 8,
      title: 'JLPT N2 Ready',
      subtitle: 'High-proficiency fluency across natural Japanese media',
    },
  },
  N1: {
    foundations: {
      words: 30,
      kanji: 25,
      grammar: 2,
      title: 'N1 Formal Foundations',
      subtitle: 'Literary style, idioms & abstract expressions',
    },
    discourse: {
      words: 70,
      kanji: 55,
      writings: 8,
      title: 'Nuance & Long-Form Writing',
      subtitle: 'Craft persuasive essays with subtle register control',
    },
    kanjiFluency: {
      words: 120,
      kanji: 95,
      strokes: 100,
      title: 'N1 Kanji Mastery',
      subtitle: 'Near-native command of Joyo kanji & rare readings',
    },
    summit: {
      words: 180,
      kanji: 140,
      grammar: 10,
      title: 'JLPT N1 Summit',
      subtitle: 'Full JLPT mastery from survival kana to advanced fluency',
    },
  },
};

function buildHigherLevelCheckpoints(
  level: 'N3' | 'N2' | 'N1',
  state: AppDatabaseState,
  writingSubmissions: number,
  strokePracticedKanji: number,
  masteredNameDrills: number
): RawCheckpointSpec[] {
  const bp = HIGHER_LEVEL_BLUEPRINTS[level];
  const lvlWords = state.words.filter((w) => w.jlpt === level);
  const lvlKanji = state.kanji.filter((k) => k.jlpt === level);
  const lvlGrammar = state.grammar.filter((g) => g.jlpt === level);

  const wKnown = knownCount(lvlWords);
  const kKnown = knownCount(lvlKanji);
  const gDone = lvlGrammar.filter((g) => g.completed).length;

  const remWords = lvlWords
    .filter((w) => w.status !== 'known')
    .slice(0, 4)
    .map((w) => w.kanjiForm);
  const remKanji = lvlKanji
    .filter((k) => k.status !== 'known')
    .slice(0, 6)
    .map((k) => k.char);

  const needsMoreContent = (targetW: number, targetK: number) =>
    lvlWords.length < targetW || lvlKanji.length < targetK;

  const stage3Reqs: RoadmapRequirement[] = [
    makeRequirement(`${level} Words Known`, wKnown, bp.kanjiFluency.words),
    makeRequirement(`${level} Kanji Known`, kKnown, bp.kanjiFluency.kanji),
    makeRequirement('Total Kanji Written', strokePracticedKanji, bp.kanjiFluency.strokes),
  ];
  if (bp.kanjiFluency.names) {
    stage3Reqs.push(
      makeRequirement('Station & Name Drills', masteredNameDrills, bp.kanjiFluency.names)
    );
  }

  return [
    {
      id: `cp_${level.toLowerCase()}_foundations`,
      jlpt: level,
      title: bp.foundations.title,
      subtitle: bp.foundations.subtitle,
      badge: `${level} · Stage 1`,
      requirements: [
        makeRequirement(`${level} Words Known`, wKnown, bp.foundations.words),
        makeRequirement(`${level} Kanji Known`, kKnown, bp.foundations.kanji),
        makeRequirement(`${level} Grammar`, gDone, bp.foundations.grammar),
      ],
      remainingWordsPreview: remWords,
      remainingKanjiPreview: remKanji,
      actionTarget: needsMoreContent(bp.foundations.words, bp.foundations.kanji)
        ? 'ai-replenish'
        : 'words-srs',
      actionLabel: needsMoreContent(bp.foundations.words, bp.foundations.kanji)
        ? `Replenish ${level} Pack with AI`
        : `Study ${level} Words`,
    },
    {
      id: `cp_${level.toLowerCase()}_discourse`,
      jlpt: level,
      title: bp.discourse.title,
      subtitle: bp.discourse.subtitle,
      badge: `${level} · Stage 2`,
      requirements: [
        makeRequirement(`${level} Words Known`, wKnown, bp.discourse.words),
        makeRequirement(`${level} Kanji Known`, kKnown, bp.discourse.kanji),
        makeRequirement('Weekly Writings', writingSubmissions, bp.discourse.writings),
      ],
      remainingWordsPreview: remWords,
      remainingKanjiPreview: remKanji,
      actionTarget: needsMoreContent(bp.discourse.words, bp.discourse.kanji)
        ? 'ai-replenish'
        : 'writing',
      actionLabel: needsMoreContent(bp.discourse.words, bp.discourse.kanji)
        ? `Replenish ${level} Pack with AI`
        : 'Open Weekly Writing',
    },
    {
      id: `cp_${level.toLowerCase()}_kanji`,
      jlpt: level,
      title: bp.kanjiFluency.title,
      subtitle: bp.kanjiFluency.subtitle,
      badge: `${level} · Stage 3`,
      requirements: stage3Reqs,
      remainingWordsPreview: remWords,
      remainingKanjiPreview: remKanji,
      actionTarget: needsMoreContent(bp.kanjiFluency.words, bp.kanjiFluency.kanji)
        ? 'ai-replenish'
        : 'kanji-write',
      actionLabel: needsMoreContent(bp.kanjiFluency.words, bp.kanjiFluency.kanji)
        ? `Replenish ${level} Pack with AI`
        : 'Practice Kanji Strokes',
    },
    {
      id: `cp_${level.toLowerCase()}_ready`,
      jlpt: level,
      title: bp.summit.title,
      subtitle: bp.summit.subtitle,
      badge: level === 'N1' ? 'N1 Summit' : `${level} Summit`,
      requirements: [
        makeRequirement(`${level} Words Known`, wKnown, bp.summit.words),
        makeRequirement(`${level} Kanji Known`, kKnown, bp.summit.kanji),
        makeRequirement(`${level} Grammar`, gDone, bp.summit.grammar),
      ],
      remainingWordsPreview: remWords,
      remainingKanjiPreview: remKanji,
      actionTarget: needsMoreContent(bp.summit.words, bp.summit.kanji)
        ? 'ai-replenish'
        : 'grammar',
      actionLabel: needsMoreContent(bp.summit.words, bp.summit.kanji)
        ? `Replenish ${level} Pack with AI`
        : `Master ${level} Grammar`,
    },
  ];
}

function finalizeCheckpoints(specs: RawCheckpointSpec[]): {
  checkpoints: RoadmapCheckpoint[];
  currentCheckpointIndex: number;
} {
  let foundCurrent = false;
  let currentCheckpointIndex = Math.max(0, specs.length - 1);

  const checkpoints: RoadmapCheckpoint[] = specs.map((spec, idx) => {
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

  return { checkpoints, currentCheckpointIndex };
}

function isSpecDone(spec: RawCheckpointSpec): boolean {
  return spec.requirements.length > 0 && spec.requirements.every((r) => r.done);
}

export function computeRoadmapCheckpoints(
  state: AppDatabaseState
): RoadmapSummary {
  const n5WordsByTier = (tier: number) =>
    state.words.filter((w) => w.jlpt === 'N5' && w.tier === tier);
  const n5KanjiByTier = (tier: number) =>
    state.kanji.filter((k) => k.jlpt === 'N5' && k.tier === tier);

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
    (w) =>
      Boolean(
        w.submittedAt ||
          w.grade ||
          (w.submissionText && w.submissionText.trim().length > 0)
      )
  ).length;
  const strokePracticedKanji = state.kanji.filter(
    (k) => (k.strokePracticedCount ?? 0) >= 1
  ).length;

  const n5AndN4Specs: RawCheckpointSpec[] = [
    {
      id: 'cp_n5_tier1',
      jlpt: 'N5',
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
      jlpt: 'N5',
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
      jlpt: 'N5',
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
      jlpt: 'N5',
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
      jlpt: 'N4',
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
      jlpt: 'N4',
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
      jlpt: 'N4',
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
      jlpt: 'N4',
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

  const n3Specs = buildHigherLevelCheckpoints(
    'N3',
    state,
    writingSubmissions,
    strokePracticedKanji,
    masteredNameDrills
  );
  const n2Specs = buildHigherLevelCheckpoints(
    'N2',
    state,
    writingSubmissions,
    strokePracticedKanji,
    masteredNameDrills
  );
  const n1Specs = buildHigherLevelCheckpoints(
    'N1',
    state,
    writingSubmissions,
    strokePracticedKanji,
    masteredNameDrills
  );

  const hasLevelItems = (lvl: JLPTLevel) =>
    state.words.some((w) => w.jlpt === lvl) ||
    state.kanji.some((k) => k.jlpt === lvl) ||
    state.grammar.some((g) => g.jlpt === lvl);

  const n4BridgeDone = isSpecDone(n5AndN4Specs[4]);
  const n4ReadyDone = isSpecDone(n5AndN4Specs[7]);
  const n3ReadyDone = isSpecDone(n3Specs[3]);

  const n3Unlocked =
    n4BridgeDone ||
    state.activeJlpt === 'N3' ||
    state.activeJlpt === 'N2' ||
    state.activeJlpt === 'N1' ||
    hasLevelItems('N3');
  const n2Unlocked =
    n4ReadyDone ||
    state.activeJlpt === 'N2' ||
    state.activeJlpt === 'N1' ||
    hasLevelItems('N2');
  const n1Unlocked =
    n3ReadyDone || state.activeJlpt === 'N1' || hasLevelItems('N1');

  const unlockedLevels: JLPTLevel[] = ['N5', 'N4'];
  const activeSpecs: RawCheckpointSpec[] = [...n5AndN4Specs];

  if (n3Unlocked) {
    unlockedLevels.push('N3');
    activeSpecs.push(...n3Specs);
  }
  if (n2Unlocked) {
    unlockedLevels.push('N2');
    activeSpecs.push(...n2Specs);
  }
  if (n1Unlocked) {
    unlockedLevels.push('N1');
    activeSpecs.push(...n1Specs);
  }

  const allSpecs = [...n5AndN4Specs, ...n3Specs, ...n2Specs, ...n1Specs];
  const { checkpoints, currentCheckpointIndex } = finalizeCheckpoints(activeSpecs);
  const { checkpoints: allCheckpoints } = finalizeCheckpoints(allSpecs);

  const n5N4Checkpoints = allCheckpoints.filter(
    (c) => c.jlpt === 'N5' || c.jlpt === 'N4'
  );
  const overallN4Percent = Math.round(
    n5N4Checkpoints.reduce((acc, c) => acc + c.percent, 0) /
      Math.max(1, n5N4Checkpoints.length)
  );

  const n3Checkpoints = allCheckpoints.filter((c) => c.jlpt === 'N3');
  const n2Checkpoints = allCheckpoints.filter((c) => c.jlpt === 'N2');
  const n1Checkpoints = allCheckpoints.filter((c) => c.jlpt === 'N1');

  let targetJlpt: JLPTLevel = 'N4';
  let targetPercent = overallN4Percent;

  if (n5N4Checkpoints.some((c) => c.status !== 'completed')) {
    targetJlpt = 'N4';
    targetPercent = overallN4Percent;
  } else if (n3Checkpoints.some((c) => c.status !== 'completed')) {
    targetJlpt = 'N3';
    targetPercent = Math.round(
      n3Checkpoints.reduce((acc, c) => acc + c.percent, 0) / n3Checkpoints.length
    );
  } else if (n2Checkpoints.some((c) => c.status !== 'completed')) {
    targetJlpt = 'N2';
    targetPercent = Math.round(
      n2Checkpoints.reduce((acc, c) => acc + c.percent, 0) / n2Checkpoints.length
    );
  } else {
    targetJlpt = 'N1';
    targetPercent = Math.round(
      n1Checkpoints.reduce((acc, c) => acc + c.percent, 0) / n1Checkpoints.length
    );
  }

  const completedCount = checkpoints.filter((c) => c.status === 'completed').length;

  return {
    checkpoints,
    allCheckpoints,
    currentCheckpointIndex,
    completedCount,
    targetJlpt,
    targetPercent,
    overallN4Percent,
    unlockedLevels,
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
