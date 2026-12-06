import { describe, expect, it } from 'vitest';
import {
  evaluateStrokeMatch,
  kanjiToUnicodeHex5,
  parseKanjiVgSvg,
} from '../lib/kanjiStrokes';

describe('KanjiVG parser & stroke evaluator', () => {
  it('converts kanji characters to lowercase 5-digit padded hex codes', () => {
    expect(kanjiToUnicodeHex5('木')).toBe('06728');
    expect(kanjiToUnicodeHex5('一')).toBe('04e00');
  });

  it('extracts ordered stroke paths and stroke numbers from KanjiVG SVG', () => {
    const sampleSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109">
        <g id="kvg:StrokePaths_06728">
          <path id="kvg:06728-s1" d="M11.5,37.26c2.12,0.61,4.59,0.39,6.75,0.15"/>
          <path id="kvg:06728-s2" d="M52.75,12.5c1.09,1.09,1.51,2.62,1.51,4.25"/>
        </g>
        <g id="kvg:StrokeNumbers_06728">
          <text transform="matrix(1 0 0 1 5.5 39.5)">1</text>
          <text transform="matrix(1 0 0 1 44.5 14.5)">2</text>
        </g>
      </svg>
    `;

    const parsed = parseKanjiVgSvg(sampleSvg, '木');
    expect(parsed.strokePaths).toHaveLength(2);
    expect(parsed.strokePaths[0]).toContain('M11.5,37.26');
    expect(parsed.strokeNumbers).toEqual([
      { num: 1, x: 5.5, y: 39.5 },
      { num: 2, x: 44.5, y: 14.5 },
    ]);
  });

  it('accepts matching strokes, flags reversed direction, and rejects off-path strokes', () => {
    const target = [
      { x: 15, y: 50 },
      { x: 50, y: 50 },
      { x: 90, y: 50 },
    ];

    const goodUser = [
      { x: 18, y: 52 },
      { x: 52, y: 49 },
      { x: 88, y: 51 },
    ];
    expect(evaluateStrokeMatch(goodUser, target).match).toBe(true);

    const reversedUser = [
      { x: 89, y: 50 },
      { x: 50, y: 50 },
      { x: 16, y: 50 },
    ];
    const revRes = evaluateStrokeMatch(reversedUser, target);
    expect(revRes.match).toBe(false);
    expect(revRes.reason).toBe('wrong_direction');

    const offPathUser = [
      { x: 50, y: 10 },
      { x: 50, y: 50 },
      { x: 50, y: 95 },
    ];
    const offRes = evaluateStrokeMatch(offPathUser, target);
    expect(offRes.match).toBe(false);
    expect(offRes.reason).toBe('off_path');
  });
});
