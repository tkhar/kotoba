import { describe, expect, it } from 'vitest';
import {
  computeJlptProgress,
  createInitialSRS,
  createKnownSRS,
  reviewSRS,
} from '../lib/srs';
import type { KanjiItem, WordItem } from '../types';

describe('SRS & JLPT level progression', () => {
  it('transitions unseen -> learning -> known on consecutive good grades and demotes on again', () => {
    const t0 = 1_000_000;
    const init = createInitialSRS(t0);

    const r1 = reviewSRS(init, 'unseen', 'good', t0);
    expect(r1.srs.box).toBe(1);
    expect(r1.status).toBe('learning');

    const r2 = reviewSRS(r1.srs, r1.status, 'good', t0 + 100);
    expect(r2.srs.box).toBe(2);
    expect(r2.status).toBe('known');

    const r3 = reviewSRS(r2.srs, r2.status, 'again', t0 + 200);
    expect(r3.srs.box).toBe(0);
    expect(r3.srs.lapses).toBe(1);
    expect(r3.status).toBe('learning');
  });

  it('promotes directly to known on easy', () => {
    const res = reviewSRS(createInitialSRS(0), 'unseen', 'easy', 5000);
    expect(res.status).toBe('known');
    expect(res.srs.box).toBeGreaterThanOrEqual(2);
  });

  it('advances activeLevel from N5 to N4 when >=80% of N5 words & kanji are known', () => {
    const words: WordItem[] = Array.from({ length: 10 }, (_, i) => ({
      id: `w_${i}`,
      kanjiForm: `w${i}`,
      kana: `w${i}`,
      segments: [{ text: `w${i}` }],
      meaning: 'm',
      pos: 'noun',
      jlpt: 'N5',
      status: i < 8 ? 'known' : 'learning',
      srs: i < 8 ? createKnownSRS(0) : createInitialSRS(0),
      addedAt: 0,
      source: 'seed',
    }));

    const kanjiUnderThreshold: KanjiItem[] = Array.from({ length: 10 }, (_, i) => ({
      id: `k_${i}`,
      char: String.fromCharCode(0x4e00 + i),
      meanings: ['m'],
      onyomi: [],
      kunyomi: [],
      sampleWords: [],
      jlpt: 'N5',
      status: i < 7 ? 'known' : 'learning',
      srs: createInitialSRS(0),
      addedAt: 0,
      source: 'seed',
    }));

    expect(computeJlptProgress(words, kanjiUnderThreshold).activeLevel).toBe('N5');

    const kanjiAtThreshold = kanjiUnderThreshold.map((k, i) =>
      i === 7 ? { ...k, status: 'known' as const } : k
    );
    expect(computeJlptProgress(words, kanjiAtThreshold).activeLevel).toBe('N4');
  });
});
