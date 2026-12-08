import { describe, expect, it } from 'vitest';
import {
  createStarterDailyListening,
  createStarterDailyReading,
} from '../data/starterContent';
import { containsUnknownKanji } from '../lib/orthography';

describe('rotating starter reading & listening library', () => {
  it('rotates through 7 distinct reading and listening titles across consecutive days', () => {
    const dates = [
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
    ];
    const knownKanji = new Set(['日', '本', '駅', '東', '京']);

    const usedReadingTitles: string[] = [];
    const usedListeningTitles: string[] = [];

    for (const dateKey of dates) {
      const r = createStarterDailyReading(dateKey, knownKanji, usedReadingTitles);
      const l = createStarterDailyListening(dateKey, usedListeningTitles);
      usedReadingTitles.push(r.title);
      usedListeningTitles.push(l.title);
    }

    expect(new Set(usedReadingTitles).size).toBe(7);
    expect(new Set(usedListeningTitles).size).toBe(7);
  });

  it('never repeats "Meeting at Tokyo Station" when it is already in usedTitles', () => {
    const knownKanji = new Set(['日', '本']);
    const nextDay = createStarterDailyReading('2026-12-09', knownKanji, [
      'Meeting at Tokyo Station',
    ]);
    expect(nextDay.title).not.toBe('Meeting at Tokyo Station');
  });

  it('sanitizes all 7 starter readings so zero unknown kanji appear', () => {
    const knownKanji = new Set(['日', '本', '駅']);
    const dates = [
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
    ];
    const used: string[] = [];

    for (const dateKey of dates) {
      const reading = createStarterDailyReading(dateKey, knownKanji, used);
      used.push(reading.title);
      expect(reading.quiz.length).toBe(3);
      for (const token of reading.tokens) {
        if (!token.isPunctuation) {
          expect(containsUnknownKanji(token.surface, knownKanji)).toBe(false);
        }
      }
    }
  });
});
