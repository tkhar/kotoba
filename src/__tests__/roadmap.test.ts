import { describe, expect, it } from 'vitest';
import { createInitialDatabaseState } from '../data/starterContent';
import { computeRoadmapCheckpoints } from '../lib/roadmap';

describe('JLPT Checkpoint Roadmap calculation', () => {
  it('starts at checkpoint 1 on fresh initial state and advances cleanly as N5 & N4 progress', () => {
    const fresh = createInitialDatabaseState(1000);
    const freshRoadmap = computeRoadmapCheckpoints(fresh);

    expect(freshRoadmap.checkpoints).toHaveLength(8);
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
});
