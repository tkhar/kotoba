export interface Point {
  x: number;
  y: number;
}

export interface StrokeNumberMarker {
  num: number;
  x: number;
  y: number;
}

export interface KanjiStrokeData {
  char: string;
  strokePaths: string[];
  strokeNumbers: StrokeNumberMarker[];
}

export interface StrokeEvaluation {
  match: boolean;
  reason: 'ok' | 'too_short' | 'wrong_direction' | 'off_path';
  meanDistance: number;
}

const memoryCache = new Map<string, KanjiStrokeData>();

export function kanjiToUnicodeHex5(ch: string): string {
  const code = ch.codePointAt(0);
  if (code === undefined) return '00000';
  return code.toString(16).padStart(5, '0').toLowerCase();
}

export function parseKanjiVgSvg(svgText: string, char = ''): KanjiStrokeData {
  // Isolate StrokePaths group if present so non-stroke paths never slip in
  const pathsGroupMatch = svgText.match(
    /<g[^>]*id="kvg:StrokePaths_[^"]*"[^>]*>([\s\S]*?)<\/g>\s*(?:<g[^>]*id="kvg:StrokeNumbers_|$|<\/svg>)/i
  );
  const pathsScope = pathsGroupMatch ? pathsGroupMatch[1] : svgText;

  const strokePaths: string[] = [];
  const pathTagRegex = /<path\b[^>]*\bd="([^"]+)"[^>]*\/?>/gi;
  let m: RegExpExecArray | null;
  while ((m = pathTagRegex.exec(pathsScope)) !== null) {
    const d = m[1].trim();
    if (d) {
      strokePaths.push(d);
    }
  }

  const strokeNumbers: StrokeNumberMarker[] = [];
  const numbersGroupMatch = svgText.match(
    /<g[^>]*id="kvg:StrokeNumbers_[^"]*"[^>]*>([\s\S]*?)<\/g>/i
  );
  if (numbersGroupMatch) {
    const numRegex =
      /<text[^>]*transform="matrix\([^)]*\s+([-.\d]+)\s+([-.\d]+)\)"[^>]*>\s*(\d+)\s*<\/text>/gi;
    let nm: RegExpExecArray | null;
    while ((nm = numRegex.exec(numbersGroupMatch[1])) !== null) {
      strokeNumbers.push({
        x: Number(nm[1]),
        y: Number(nm[2]),
        num: Number(nm[3]),
      });
    }
  }

  return {
    char,
    strokePaths,
    strokeNumbers,
  };
}

export async function fetchKanjiStrokes(
  ch: string
): Promise<KanjiStrokeData | null> {
  const clean = ch.trim().slice(0, 1);
  if (!clean) return null;

  const hex = kanjiToUnicodeHex5(clean);
  const mem = memoryCache.get(hex);
  if (mem) return mem;

  const storageKey = `kotoba_kanjivg_${hex}`;
  if (typeof localStorage !== 'undefined') {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached) as KanjiStrokeData;
        if (Array.isArray(parsed.strokePaths) && parsed.strokePaths.length > 0) {
          memoryCache.set(hex, parsed);
          return parsed;
        }
      }
    } catch {
      // Ignore storage parse error
    }
  }

  try {
    const url = `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${hex}.svg`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const svgText = await res.text();
    const parsed = parseKanjiVgSvg(svgText, clean);
    if (parsed.strokePaths.length === 0) return null;

    memoryCache.set(hex, parsed);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(parsed));
      } catch {
        // Ignore quota exceeded
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function polylineLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

export function resamplePolyline(points: Point[], count = 20): Point[] {
  if (points.length === 0) return [];
  if (points.length === 1 || count <= 1) {
    return Array.from({ length: Math.max(1, count) }, () => ({ ...points[0] }));
  }

  const totalLen = polylineLength(points);
  if (totalLen === 0) {
    return Array.from({ length: count }, () => ({ ...points[0] }));
  }

  const cumulative: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    const seg = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumulative.push(cumulative[i - 1] + seg);
  }

  const out: Point[] = [];
  for (let k = 0; k < count; k++) {
    const targetDist = (k / (count - 1)) * totalLen;
    let segIdx = 0;
    while (segIdx < cumulative.length - 2 && cumulative[segIdx + 1] < targetDist) {
      segIdx++;
    }
    const segStart = cumulative[segIdx];
    const segEnd = cumulative[segIdx + 1];
    const span = segEnd - segStart;
    const t = span > 0 ? (targetDist - segStart) / span : 0;
    out.push({
      x: points[segIdx].x + t * (points[segIdx + 1].x - points[segIdx].x),
      y: points[segIdx].y + t * (points[segIdx + 1].y - points[segIdx].y),
    });
  }
  return out;
}

export function sampleSvgPathPoints(d: string, count = 20): Point[] {
  if (typeof document === 'undefined') return [];
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  const totalLen = path.getTotalLength();
  if (!Number.isFinite(totalLen) || totalLen <= 0) return [];

  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const pt = path.getPointAtLength((i / Math.max(1, count - 1)) * totalLen);
    points.push({ x: pt.x, y: pt.y });
  }
  return points;
}

export function evaluateStrokeMatch(
  userPoints: Point[],
  targetPoints: Point[]
): StrokeEvaluation {
  if (userPoints.length < 2 || targetPoints.length < 2) {
    return { match: false, reason: 'too_short', meanDistance: 999 };
  }

  const userLen = polylineLength(userPoints);
  const targetLen = polylineLength(targetPoints);
  if (userLen < 6 || (targetLen > 18 && userLen < targetLen * 0.35)) {
    return { match: false, reason: 'too_short', meanDistance: 999 };
  }

  const sampleCount = 20;
  const u = resamplePolyline(userPoints, sampleCount);
  const t = resamplePolyline(targetPoints, sampleCount);

  const dStart = Math.hypot(u[0].x - t[0].x, u[0].y - t[0].y);
  const dEnd = Math.hypot(
    u[sampleCount - 1].x - t[sampleCount - 1].x,
    u[sampleCount - 1].y - t[sampleCount - 1].y
  );

  let sumFwd = 0;
  let sumRev = 0;
  for (let i = 0; i < sampleCount; i++) {
    sumFwd += Math.hypot(u[i].x - t[i].x, u[i].y - t[i].y);
    const revT = t[sampleCount - 1 - i];
    sumRev += Math.hypot(u[i].x - revT.x, u[i].y - revT.y);
  }

  const meanFwd = sumFwd / sampleCount;
  const meanRev = sumRev / sampleCount;

  const dStartRev = Math.hypot(
    u[0].x - t[sampleCount - 1].x,
    u[0].y - t[sampleCount - 1].y
  );
  const dEndRev = Math.hypot(
    u[sampleCount - 1].x - t[0].x,
    u[sampleCount - 1].y - t[0].y
  );

  if (
    meanRev + 4 < meanFwd &&
    dStartRev <= 28 &&
    dEndRev <= 30 &&
    meanRev <= 22
  ) {
    return { match: false, reason: 'wrong_direction', meanDistance: meanFwd };
  }

  const match = dStart <= 28 && dEnd <= 30 && meanFwd <= 22;
  return {
    match,
    reason: match ? 'ok' : 'off_path',
    meanDistance: meanFwd,
  };
}
