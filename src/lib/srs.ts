import type { ItemStatus, JLPTLevel, KanjiItem, SRSGrade, SRSState, WordItem } from '../types';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const BOX_INTERVALS_MS = [
  10 * MINUTE_MS, // box 0 (lapsed / immediate)
  1 * DAY_MS, // box 1
  3 * DAY_MS, // box 2 -> known
  7 * DAY_MS, // box 3 -> known
  14 * DAY_MS, // box 4 -> known
  30 * DAY_MS, // box 5 -> known
];

export const JLPT_ORDER: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

export function createInitialSRS(now = Date.now()): SRSState {
  return {
    box: 0,
    nextReviewAt: now,
    reviews: 0,
    lapses: 0,
  };
}

export function createKnownSRS(now = Date.now()): SRSState {
  return {
    box: 3,
    nextReviewAt: now + 7 * DAY_MS,
    reviews: 1,
    lapses: 0,
    lastReviewedAt: now,
  };
}

export function reviewSRS(
  srs: SRSState,
  _currentStatus: ItemStatus,
  grade: SRSGrade,
  now = Date.now()
): { srs: SRSState; status: ItemStatus } {
  let nextBox = srs.box;
  let nextStatus: ItemStatus;
  let lapses = srs.lapses;

  if (grade === 'again') {
    nextBox = 0;
    lapses += 1;
    nextStatus = 'learning';
  } else if (grade === 'good') {
    nextBox = Math.min(5, srs.box + 1);
    nextStatus = nextBox >= 2 ? 'known' : 'learning';
  } else {
    // 'easy'
    nextBox = Math.min(5, Math.max(2, srs.box + 2));
    nextStatus = 'known';
  }

  const interval = BOX_INTERVALS_MS[nextBox] ?? BOX_INTERVALS_MS[BOX_INTERVALS_MS.length - 1];

  return {
    srs: {
      box: nextBox,
      nextReviewAt: now + interval,
      reviews: srs.reviews + 1,
      lapses,
      lastReviewedAt: now,
    },
    status: nextStatus,
  };
}

export interface LevelProgressStats {
  level: JLPTLevel;
  wordsKnown: number;
  wordsTotal: number;
  kanjiKnown: number;
  kanjiTotal: number;
  wordRatio: number;
  kanjiRatio: number;
  combinedPercent: number;
  mastered: boolean;
}

export interface JlptProgressSummary {
  activeLevel: JLPTLevel;
  levels: Record<JLPTLevel, LevelProgressStats>;
}

export function computeJlptProgress(
  words: WordItem[],
  kanji: KanjiItem[]
): JlptProgressSummary {
  const levels = {} as Record<JLPTLevel, LevelProgressStats>;

  for (const level of JLPT_ORDER) {
    const levelWords = words.filter((w) => w.jlpt === level);
    const levelKanji = kanji.filter((k) => k.jlpt === level);
    const wordsKnown = levelWords.filter((w) => w.status === 'known').length;
    const kanjiKnown = levelKanji.filter((k) => k.status === 'known').length;
    const wordsTotal = levelWords.length;
    const kanjiTotal = levelKanji.length;

    const wordRatio = wordsTotal > 0 ? wordsKnown / wordsTotal : 0;
    const kanjiRatio = kanjiTotal > 0 ? kanjiKnown / kanjiTotal : 0;
    const totalCount = wordsTotal + kanjiTotal;
    const combinedPercent =
      totalCount > 0 ? Math.round(((wordsKnown + kanjiKnown) / totalCount) * 100) : 0;

    // Mastered when the level has content and >= 80% of words & >= 80% of kanji are known
    const mastered =
      wordsTotal > 0 &&
      kanjiTotal > 0 &&
      wordRatio >= 0.8 &&
      kanjiRatio >= 0.8;

    levels[level] = {
      level,
      wordsKnown,
      wordsTotal,
      kanjiKnown,
      kanjiTotal,
      wordRatio,
      kanjiRatio,
      combinedPercent,
      mastered,
    };
  }

  let activeLevel: JLPTLevel = 'N5';
  for (let i = 0; i < JLPT_ORDER.length - 1; i++) {
    const lvl = JLPT_ORDER[i];
    if (levels[lvl].mastered) {
      activeLevel = JLPT_ORDER[i + 1];
    } else {
      break;
    }
  }

  return { activeLevel, levels };
}
