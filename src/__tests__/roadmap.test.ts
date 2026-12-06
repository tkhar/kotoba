import { describe, expect, it } from 'vitest';
import { createInitialDatabaseState } from '../data/starterContent';
import { computeRoadmapCheckpoints } from '../lib/roadmap';
import { createKnownSRS } from '../lib/srs';
import type { GrammarPoint, JLPTLevel, KanjiItem, WordItem } from '../types';

function makeDummyWords(jlpt: JLPTLevel, count: number): WordItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `w_${jlpt}_${i}`,
    kanjiForm: `${jlpt}語${i}`,
    kana: `ご${i}`,
    segments: [{ text: `${jlpt}語${i}` }],
    meaning: `meaning ${i}`,
    pos: 'noun',
    jlpt,
    status: 'known',
    srs: createKnownSRS(1000),
    addedAt: 1000,
    source: 'ai',
  }));
}

function makeDummyKanji(jlpt: JLPTLevel, count: number): KanjiItem[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `k_${jlpt}_${i}`,
    char: String.fromCharCode(0x4e00 + i),
    meanings: [`m${i}`],
    onyomi: [],
    kunyomi: [],
    sampleWords: [],
    jlpt,
    status: 'known',
    srs: createKnownSRS(1000),
    strokePracticedCount: 1,
    addedAt: 1000,
    source: 'ai',
  }));
}

function makeDummyGrammar(jlpt: JLPTLevel, count: number): GrammarPoint[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `g_${jlpt}_${i}`,
    pattern: `〜${jlpt}_${i}`,
    meaning: 'pattern',
    formation: 'V',
    explanation: 'exp',
    jlpt,
    weekKey: '2026-W49',
    examples: [],
    exercises: [],
    completed: true,
  }));
}

describe('JLPT Checkpoint Roadmap calculation', () => {
  it('starts at checkpoint 1 on fresh initial state and advances cleanly as N5 & N4 progress', () => {
    const fresh = createInitialDatabaseState(1000);
    const freshRoadmap = computeRoadmapCheckpoints(fresh);

    expect(freshRoadmap.checkpoints).toHaveLength(8);
    expect(freshRoadmap.allCheckpoints).toHaveLength(20);
    expect(freshRoadmap.targetJlpt).toBe('N4');
    expect(freshRoadmap.currentCheckpointIndex).toBe(0);
    expect(freshRoadmap.checkpoints[0].status).toBe('current');
    expect(freshRoadmap.overallN4Percent).toBe(0);

    // Complete Tier 1 N5 words & kanji
    const tier1Done = {
      ...fresh,
      words: fresh.words.map((w) =>
        w.jlpt === 'N5' && w.tier === 1 ? { ...w, status: 'known' as const } : w
      ),
      kanji: fresh.kanji.map((k) =>
        k.jlpt === 'N5' && k.tier === 1 ? { ...k, status: 'known' as const } : k
      ),
    };
    const afterT1 = computeRoadmapCheckpoints(tier1Done);
    expect(afterT1.checkpoints[0].status).toBe('completed');
    expect(afterT1.checkpoints[0].percent).toBe(100);
    expect(afterT1.currentCheckpointIndex).toBe(1);
    expect(afterT1.checkpoints[1].status).toBe('current');
  });

  it('tracks kanji stroke practices and completed grammar in later checkpoints', () => {
    const state = createInitialDatabaseState(1000);
    const updated = {
      ...state,
      words: state.words.map((w) => ({ ...w, status: 'known' as const })),
      kanji: state.kanji.map((k, idx) => ({
        ...k,
        status: 'known' as const,
        strokePracticedCount: idx < 10 ? 1 : 0,
      })),
      nameDrills: state.nameDrills.map((n, idx) =>
        idx < 10 ? { ...n, attempts: 1, correctCount: 1 } : n
      ),
      grammar: state.grammar.map((g) => ({ ...g, completed: true })),
      weeklyWritings: Object.fromEntries(
        Object.entries(state.weeklyWritings).map(([k, w]) => [
          k,
          { ...w, submissionText: '毎日勉強しています。', submittedAt: 2000 },
        ])
      ),
    };

    const summary = computeRoadmapCheckpoints(updated);
    expect(summary.completedCount).toBeGreaterThanOrEqual(6);
    expect(summary.stats.strokePracticedKanji).toBe(10);
    expect(summary.overallN4Percent).toBeGreaterThan(75);
  });

  it('dynamically unfolds N3, N2, and N1 checkpoints and advances targetJlpt as tiers complete', () => {
    const base = createInitialDatabaseState(1000);
    const n4CompleteState = {
      ...base,
      words: [
        ...base.words.map((w) => ({ ...w, status: 'known' as const })),
        ...makeDummyWords('N4', 45),
      ],
      kanji: [
        ...base.kanji.map((k) => ({
          ...k,
          status: 'known' as const,
          strokePracticedCount: 1,
        })),
        ...makeDummyKanji('N4', 25),
      ],
      nameDrills: base.nameDrills.map((n) => ({ ...n, attempts: 1, correctCount: 1 })),
      grammar: base.grammar.map((g) => ({ ...g, completed: true })),
      weeklyWritings: Object.fromEntries(
        Object.entries(base.weeklyWritings).map(([k, w]) => [
          k,
          { ...w, submissionText: 'テストです。', submittedAt: 2000 },
        ])
      ),
    };

    const atN3 = computeRoadmapCheckpoints(n4CompleteState);
    expect(atN3.targetJlpt).toBe('N3');
    expect(atN3.unlockedLevels).toEqual(['N5', 'N4', 'N3', 'N2']);
    expect(atN3.checkpoints.some((c) => c.jlpt === 'N3')).toBe(true);
    expect(atN3.checkpoints.some((c) => c.jlpt === 'N2')).toBe(true);

    const n3CompleteState = {
      ...n4CompleteState,
      words: [...n4CompleteState.words, ...makeDummyWords('N3', 95)],
      kanji: [...n4CompleteState.kanji, ...makeDummyKanji('N3', 70)],
      grammar: [...n4CompleteState.grammar, ...makeDummyGrammar('N3', 6)],
      weeklyWritings: {
        ...n4CompleteState.weeklyWritings,
        '2026-W50': {
          ...Object.values(n4CompleteState.weeklyWritings)[0],
          id: 'w2',
          weekKey: '2026-W50',
          submittedAt: 3000,
        },
        '2026-W51': {
          ...Object.values(n4CompleteState.weeklyWritings)[0],
          id: 'w3',
          weekKey: '2026-W51',
          submittedAt: 4000,
        },
      },
    };

    const atN2 = computeRoadmapCheckpoints(n3CompleteState);
    expect(atN2.targetJlpt).toBe('N2');
    expect(atN2.unlockedLevels).toEqual(['N5', 'N4', 'N3', 'N2', 'N1']);
    expect(atN2.checkpoints).toHaveLength(20);
  });
});
