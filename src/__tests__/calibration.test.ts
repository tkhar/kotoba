import { describe, expect, it } from 'vitest';
import { createSeedKanji } from '../data/n5Kanji';
import { createSeedWords } from '../data/n5Words';
import {
  CALIBRATION_QUESTIONS,
  applyCalibrationResults,
} from '../data/starterContent';

describe('N5 calibration partitioning', () => {
  it('marks tested tiers known when answered accurately and queues missed items for learning', () => {
    const answers: Record<string, number | null> = {};
    for (const q of CALIBRATION_QUESTIONS) {
      // Answer Tiers 1-3 right, miss Tier 4
      answers[q.id] = q.tier <= 3 ? q.correctIndex : null;
    }

    const result = applyCalibrationResults(
      createSeedWords(100),
      createSeedKanji(100),
      answers,
      100
    );

    expect(result.summary.totalCorrect).toBe(12);
    expect(result.summary.knownWordsCount).toBeGreaterThan(40);
    expect(result.summary.knownKanjiCount).toBeGreaterThan(40);

    // Tier 4 explicitly missed item w_tenki should be learning
    const tenki = result.words.find((w) => w.id === 'w_tenki');
    expect(tenki?.status).toBe('learning');

    // Tier 1 explicitly passed item w_mizu should be known
    const mizu = result.words.find((w) => w.id === 'w_mizu');
    expect(mizu?.status).toBe('known');

    // N4 bridge items remain unseen after calibration
    const aoi = result.words.find((w) => w.id === 'w_aoi');
    expect(aoi?.status).toBe('unseen');
  });
});
