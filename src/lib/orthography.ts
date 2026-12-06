import type { PassageToken, WordItem } from '../types';

const KANJI_REGEX = /[\u4E00-\u9FAF\u3400-\u4DBF]/;

export function isKanjiChar(ch: string): boolean {
  if (!ch || ch.length === 0) return false;
  return KANJI_REGEX.test(ch[0]);
}

export function containsKanji(text: string): boolean {
  for (const ch of text) {
    if (isKanjiChar(ch)) return true;
  }
  return false;
}

export function extractKanjiChars(text: string): string[] {
  const seen = new Set<string>();
  for (const ch of text) {
    if (isKanjiChar(ch)) {
      seen.add(ch);
    }
  }
  return Array.from(seen);
}

/**
 * Checks if any kanji character (or iteration mark `々` not preceded by a known kanji)
 * is outside the user's known kanji set.
 */
export function containsUnknownKanji(text: string, knownKanji: Set<string>): boolean {
  let prevCharWasKnownKanji = false;
  for (const ch of text) {
    if (ch === '々') {
      if (!prevCharWasKnownKanji) {
        return true;
      }
      continue;
    }
    if (isKanjiChar(ch)) {
      if (!knownKanji.has(ch)) {
        return true;
      }
      prevCharWasKnownKanji = true;
    } else {
      prevCharWasKnownKanji = false;
    }
  }
  return false;
}

export interface AnnotatedSegment {
  surface: string;
  furigana?: string;
  known: boolean;
}

export interface FormattedWordResult {
  display: string;
  hasUnknownKanji: boolean;
  annotatedSegments: AnnotatedSegment[];
}

/**
 * Formats a WordItem according to the user's known kanji set.
 * - Known segments render in kanji.
 * - Segments containing unknown kanji fall back to their segment reading (hiragana/katakana).
 * - Whole irregular words (e.g. 今日 -> [{ text: '今日', reading: 'きょう' }]) stay atomic so partial
 *   kanji knowledge never produces broken readings like `今び`.
 */
export function formatWordForKnownKanji(
  word: WordItem,
  knownKanji: Set<string>
): FormattedWordResult {
  const segments =
    word.segments && word.segments.length > 0
      ? word.segments
      : [{ text: word.kanjiForm, reading: word.kana }];

  let display = '';
  let hasUnknownKanji = false;
  const annotatedSegments: AnnotatedSegment[] = [];

  for (const seg of segments) {
    const segHasKanji = containsKanjiOrIteration(seg.text);
    if (!segHasKanji) {
      display += seg.text;
      annotatedSegments.push({ surface: seg.text, known: true });
      continue;
    }

    const unknownInSeg = containsUnknownKanji(seg.text, knownKanji);
    if (unknownInSeg) {
      hasUnknownKanji = true;
      const fallback = seg.reading ?? word.kana;
      display += fallback;
      annotatedSegments.push({
        surface: seg.text,
        furigana: seg.reading,
        known: false,
      });
    } else {
      display += seg.text;
      annotatedSegments.push({
        surface: seg.text,
        furigana: seg.reading,
        known: true,
      });
    }
  }

  return {
    display,
    hasUnknownKanji,
    annotatedSegments,
  };
}

function containsKanjiOrIteration(text: string): boolean {
  for (const ch of text) {
    if (isKanjiChar(ch) || ch === '々') return true;
  }
  return false;
}

/**
 * Sanitizes passage tokens returned by an LLM (or starter data) so zero unknown kanji
 * appear in the rendered reading passage.
 */
export function sanitizeTokensWithKnownKanji(
  tokens: PassageToken[],
  knownKanji: Set<string>
): PassageToken[] {
  return tokens.map((token) => {
    if (token.isPunctuation || !containsUnknownKanji(token.surface, knownKanji)) {
      return token;
    }
    // Fall back to the kana reading when any kanji in surface is unknown.
    const cleanReading =
      token.reading && !containsUnknownKanji(token.reading, knownKanji)
        ? token.reading
        : stripUnknownKanjiFallback(token.surface, knownKanji);
    return {
      ...token,
      surface: cleanReading,
    };
  });
}

function stripUnknownKanjiFallback(text: string, knownKanji: Set<string>): string {
  let out = '';
  for (const ch of text) {
    if (isKanjiChar(ch) && !knownKanji.has(ch)) {
      out += '・';
    } else if (ch === '々') {
      out += '・';
    } else {
      out += ch;
    }
  }
  return out;
}
