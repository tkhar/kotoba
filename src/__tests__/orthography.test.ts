import { describe, expect, it } from 'vitest';
import {
  containsUnknownKanji,
  formatWordForKnownKanji,
  sanitizeTokensWithKnownKanji,
} from '../lib/orthography';
import { createInitialSRS } from '../lib/srs';
import type { PassageToken, WordItem } from '../types';

function makeWord(partial: Partial<WordItem>): WordItem {
  return {
    id: 'test',
    kanjiForm: '今日',
    kana: 'きょう',
    segments: [{ text: '今日', reading: 'きょう' }],
    meaning: 'today',
    pos: 'noun',
    jlpt: 'N5',
    status: 'known',
    srs: createInitialSRS(0),
    addedAt: 0,
    source: 'seed',
    ...partial,
  };
}

describe('orthography engine (Word vs Kanji separation)', () => {
  it('renders partial kanji knowledge cleanly segment-by-segment (土曜日 with only 日 known -> どよう日)', () => {
    const doyoubi = makeWord({
      kanjiForm: '土曜日',
      kana: 'どようび',
      segments: [
        { text: '土', reading: 'ど' },
        { text: '曜', reading: 'よう' },
        { text: '日', reading: 'び' },
      ],
    });
    const result = formatWordForKnownKanji(doyoubi, new Set(['日']));
    expect(result.display).toBe('どよう日');
    expect(result.hasUnknownKanji).toBe(true);
  });

  it('protects irregular compounds atomically (今日 with only 今 known -> きょう)', () => {
    const kyou = makeWord({
      kanjiForm: '今日',
      kana: 'きょう',
      segments: [{ text: '今日', reading: 'きょう' }],
    });
    const partial = formatWordForKnownKanji(kyou, new Set(['今']));
    expect(partial.display).toBe('きょう');
    expect(partial.hasUnknownKanji).toBe(true);

    const bothKnown = formatWordForKnownKanji(kyou, new Set(['今', '日']));
    expect(bothKnown.display).toBe('今日');
    expect(bothKnown.hasUnknownKanji).toBe(false);
  });

  it('renders full kanji when all component kanji are known (食べる with 食 known)', () => {
    const taberu = makeWord({
      kanjiForm: '食べる',
      kana: 'たべる',
      segments: [{ text: '食', reading: 'た' }, { text: 'べる' }],
    });
    const res = formatWordForKnownKanji(taberu, new Set(['食']));
    expect(res.display).toBe('食べる');
    expect(res.hasUnknownKanji).toBe(false);
  });

  it('treats iteration mark 々 as unknown when preceding kanji is unknown', () => {
    expect(containsUnknownKanji('人々', new Set(['人']))).toBe(false);
    expect(containsUnknownKanji('人々', new Set())).toBe(true);
  });

  it('sanitizes LLM passage tokens so zero unknown kanji leak through', () => {
    const tokens: PassageToken[] = [
      { surface: '昨日', reading: 'きのう', meaning: 'yesterday' },
      { surface: 'は', reading: 'は' },
      { surface: '東京', reading: 'とうきょう', meaning: 'Tokyo' },
      { surface: 'へ', reading: 'へ' },
      { surface: '行きました', reading: 'いきました', meaning: 'went' },
      { surface: '。', reading: '', isPunctuation: true },
    ];
    const knownKanji = new Set(['東', '京']);
    const cleaned = sanitizeTokensWithKnownKanji(tokens, knownKanji);

    expect(cleaned.map((t) => t.surface).join('')).toBe(
      'きのうは東京へいきました。'
    );
    for (const token of cleaned) {
      if (!token.isPunctuation) {
        expect(containsUnknownKanji(token.surface, knownKanji)).toBe(false);
      }
    }
  });
});
