export interface ShuffledChoice {
  text: string;
  originalIndex: number;
}

/**
 * Returns a shuffled copy of `choices`, preserving each option's original index
 * so answers can still be evaluated accurately against `correctIndex`.
 */
export function shuffleChoices(
  choices: string[],
  rng: () => number = Math.random
): ShuffledChoice[] {
  const mapped: ShuffledChoice[] = choices.map((text, originalIndex) => ({
    text,
    originalIndex,
  }));

  for (let i = mapped.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [mapped[i], mapped[j]] = [mapped[j], mapped[i]];
  }

  return mapped;
}

/**
 * Shuffles a quiz item's `choices` in place (copying cleanly) and updates
 * `correctIndex` to track the originally correct option.
 */
export function shuffleQuizItemChoices<
  T extends { choices: string[]; correctIndex: number },
>(item: T, rng: () => number = Math.random): T {
  const shuffled = shuffleChoices(item.choices, rng);
  const newCorrectIndex = shuffled.findIndex(
    (opt) => opt.originalIndex === item.correctIndex
  );

  return {
    ...item,
    choices: shuffled.map((opt) => opt.text),
    correctIndex: newCorrectIndex >= 0 ? newCorrectIndex : 0,
  };
}
