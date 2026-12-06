import { describe, expect, it } from 'vitest';
import { createSeedKanji } from '../data/n5Kanji';
import { createSeedWords } from '../data/n5Words';
import {
  CALIBRATION_QUESTIONS,
  applyCalibrationResults,
} from '../data/starterContent';
import { shuffleChoices, shuffleQuizItemChoices } from '../lib/quizShuffle';

function createDeterministicRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('quiz choice shuffling', () => {
  it('preserves every option and accurate originalIndex mapping', () => {
    const choices = ['water', 'fire', 'tree', 'mountain'];
    const rng = createDeterministicRng(123);
    const shuffled = shuffleChoices(choices, rng);

    expect(shuffled).toHaveLength(choices.length);
    for (const opt of shuffled) {
      expect(choices[opt.originalIndex]).toBe(opt.text);
    }

    const seenIndices = new Set(shuffled.map((o) => o.originalIndex));
    expect(seenIndices.size).toBe(choices.length);
  });

  it('places correct answers across non-zero display positions across CALIBRATION_QUESTIONS while scoring 16/16 via originalIndex', () => {
    const rng = createDeterministicRng(7);
    const answers: Record<string, number | null> = {};
    const displayCorrectIndices: number[] = [];

    for (const q of CALIBRATION_QUESTIONS) {
      const shuffled = shuffleChoices(q.choices, rng);
      const displayIdx = shuffled.findIndex(
        (opt) => opt.originalIndex === q.correctIndex
      );
      displayCorrectIndices.push(displayIdx);
      answers[q.id] = shuffled[displayIdx].originalIndex;
    }

    // Correct answer should not stay stuck at index 0 for every question
    expect(displayCorrectIndices.some((idx) => idx !== 0)).toBe(true);
    expect(new Set(displayCorrectIndices).size).toBeGreaterThan(1);

    const calibrationResult = applyCalibrationResults(
      createSeedWords(100),
      createSeedKanji(100),
      answers,
      100
    );
    expect(calibrationResult.summary.totalCorrect).toBe(16);
  });

  it('updates correctIndex cleanly in shuffleQuizItemChoices', () => {
    const rng = createDeterministicRng(99);
    const original = {
      id: 'q1',
      question: 'Pick the right reading',
      choices: ['たなか', 'たちゅう', 'だなか', 'やまもと'],
      correctIndex: 0,
      explanation: '田中 is read たなか.',
    };

    const shuffled = shuffleQuizItemChoices(original, rng);
    expect(shuffled.choices).toHaveLength(4);
    expect(shuffled.choices[shuffled.correctIndex]).toBe(
      original.choices[original.correctIndex]
    );
  });
});
