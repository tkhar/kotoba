import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Play, RotateCcw, Undo2 } from 'lucide-react';
import {
  evaluateStrokeMatch,
  fetchKanjiStrokes,
  sampleSvgPathPoints,
  type KanjiStrokeData,
  type Point,
} from '../lib/kanjiStrokes';

interface KanjiStrokePadProps {
  char: string;
  onPracticeCompleted: () => void;
}

function pointsToSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  const [first, ...rest] = points;
  return (
    `M ${first.x.toFixed(1)} ${first.y.toFixed(1)} ` +
    rest.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  );
}

export const KanjiStrokePad: React.FC<KanjiStrokePadProps> = ({
  char,
  onPracticeCompleted,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const completedFiredRef = useRef(false);

  const [strokeData, setStrokeData] = useState<KanjiStrokeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showGuide, setShowGuide] = useState(true);

  const [completedStrokes, setCompletedStrokes] = useState(0);
  const [freehandStrokes, setFreehandStrokes] = useState<Point[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<Point[]>([]);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'hint' | 'warn';
    text: string;
  } | null>(null);
  const [missCount, setMissCount] = useState(0);

  // Stroke order animation state
  const [animatingIdx, setAnimatingIdx] = useState<number | null>(null);
  const [animProgress, setAnimProgress] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setStrokeData(null);
    setCompletedStrokes(0);
    setFreehandStrokes([]);
    setCurrentStroke([]);
    setFeedback(null);
    setMissCount(0);
    setAnimatingIdx(null);
    completedFiredRef.current = false;

    void fetchKanjiStrokes(char).then((data) => {
      if (cancelled) return;
      setStrokeData(data);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [char]);

  const targetPointsByStroke = useMemo(() => {
    if (!strokeData) return [];
    return strokeData.strokePaths.map((d) => sampleSvgPathPoints(d, 20));
  }, [strokeData]);

  const totalStrokes = strokeData?.strokePaths.length ?? 0;
  const isGuidedComplete = totalStrokes > 0 && completedStrokes >= totalStrokes;

  useEffect(() => {
    if (isGuidedComplete && !completedFiredRef.current) {
      completedFiredRef.current = true;
      onPracticeCompleted();
    }
  }, [isGuidedComplete, onPracticeCompleted]);

  // Animate stroke order 1 -> N
  useEffect(() => {
    if (animatingIdx === null || !strokeData) return;
    let rafId = 0;
    const startTime = performance.now();
    const durationMs = 520;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      setAnimProgress(t);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else if (animatingIdx + 1 < strokeData.strokePaths.length) {
        setAnimatingIdx(animatingIdx + 1);
      } else {
        setTimeout(() => setAnimatingIdx(null), 350);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animatingIdx, strokeData]);

  const clientToSvgPoint = (clientX: number, clientY: number): Point | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(109, ((clientX - rect.left) / rect.width) * 109)),
      y: Math.max(0, Math.min(109, ((clientY - rect.top) / rect.height) * 109)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (animatingIdx !== null) return;
    if (strokeData && isGuidedComplete) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    if (!pt) return;

    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unavailable
    }
    setCurrentStroke([pt]);
    setFeedback(null);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    setCurrentStroke((prev) => [...prev, pt]);
  };

  const finishStroke = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    const drawn = currentStroke;
    setCurrentStroke([]);

    if (drawn.length < 2) return;

    if (!strokeData) {
      // Offline freehand mode
      setFreehandStrokes((prev) => [...prev, drawn]);
      return;
    }

    const expectedIdx = completedStrokes;
    const targetPoints = targetPointsByStroke[expectedIdx] ?? [];
    const evalRes = evaluateStrokeMatch(drawn, targetPoints);

    if (evalRes.match) {
      const nextCount = expectedIdx + 1;
      setCompletedStrokes(nextCount);
      setMissCount(0);
      if (nextCount >= totalStrokes) {
        setFeedback({
          type: 'ok',
          text: `Complete! All ${totalStrokes} strokes written cleanly.`,
        });
      } else {
        setFeedback({
          type: 'ok',
          text: `Stroke ${nextCount}/${totalStrokes} ✓`,
        });
      }
      return;
    }

    if (evalRes.reason === 'too_short') {
      setFeedback({ type: 'warn', text: 'Draw the full stroke smoothly.' });
      return;
    }

    const nextMiss = missCount + 1;
    setMissCount(nextMiss);

    if (evalRes.reason === 'wrong_direction') {
      setFeedback({
        type: 'warn',
        text: 'Reverse direction — start from the red dot.',
      });
    } else if (nextMiss >= 2) {
      setFeedback({
        type: 'hint',
        text: `Follow the highlighted stroke #${expectedIdx + 1}.`,
      });
    } else {
      setFeedback({
        type: 'warn',
        text: `Try stroke #${expectedIdx + 1} again.`,
      });
    }
  };

  const handleClear = () => {
    setCompletedStrokes(0);
    setFreehandStrokes([]);
    setCurrentStroke([]);
    setFeedback(null);
    setMissCount(0);
    setAnimatingIdx(null);
    completedFiredRef.current = false;
  };

  const handleUndo = () => {
    setFeedback(null);
    if (strokeData) {
      setCompletedStrokes((c) => Math.max(0, c - 1));
    } else {
      setFreehandStrokes((prev) => prev.slice(0, -1));
    }
  };

  const currentTargetStart =
    strokeData && !isGuidedComplete
      ? targetPointsByStroke[completedStrokes]?.[0] ?? null
      : null;

  return (
    <div className="space-y-3">
      {/* Square Calligraphy Drawing Surface */}
      <div className="relative w-full max-w-[300px] aspect-square mx-auto bg-white rounded-3xl border-2 border-stone-200 shadow-sm overflow-hidden">
        {/* Offline / Fallback Ghost Character */}
        {!strokeData && showGuide && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
            <span className="font-jp text-[200px] leading-none text-stone-200/80">
              {char}
            </span>
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox="0 0 109 109"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="w-full h-full select-none cursor-crosshair"
        >
          {/* Dashed Calligraphy Crosshairs & Diagonals */}
          <line
            x1="54.5"
            y1="0"
            x2="54.5"
            y2="109"
            stroke="#E7E5E4"
            strokeWidth="0.8"
            strokeDasharray="2.5 2.5"
          />
          <line
            x1="0"
            y1="54.5"
            x2="109"
            y2="54.5"
            stroke="#E7E5E4"
            strokeWidth="0.8"
            strokeDasharray="2.5 2.5"
          />
          <rect
            x="4"
            y="4"
            width="101"
            height="101"
            fill="none"
            stroke="#F5F5F4"
            strokeWidth="0.8"
          />

          {/* Ghost Template Strokes (when KanjiVG data available) */}
          {strokeData &&
            strokeData.strokePaths.map((d, idx) => {
              const isHighlightedHint =
                !isGuidedComplete && idx === completedStrokes && missCount >= 2;
              if (!showGuide && !isHighlightedHint) return null;
              return (
                <path
                  key={`ghost-${idx}`}
                  d={d}
                  fill="none"
                  stroke={isHighlightedHint ? '#818CF8' : '#E7E5E4'}
                  strokeWidth={isHighlightedHint ? '5.2' : '4.5'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

          {/* Stroke Order Animation Layer */}
          {strokeData &&
            animatingIdx !== null &&
            strokeData.strokePaths.map((d, idx) => {
              if (idx > animatingIdx) return null;
              const isCurrentAnim = idx === animatingIdx;
              return (
                <path
                  key={`anim-${idx}`}
                  d={d}
                  fill="none"
                  stroke={isCurrentAnim ? '#DC2626' : '#4F46E5'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={100}
                  strokeDasharray="100"
                  strokeDashoffset={isCurrentAnim ? 100 * (1 - animProgress) : 0}
                />
              );
            })}

          {/* Completed Guided Strokes (when not animating) */}
          {strokeData &&
            animatingIdx === null &&
            strokeData.strokePaths.slice(0, completedStrokes).map((d, idx) => (
              <path
                key={`done-${idx}`}
                d={d}
                fill="none"
                stroke="#1C1917"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

          {/* Current Expected Stroke Start Dot */}
          {animatingIdx === null &&
            showGuide &&
            currentTargetStart &&
            !isGuidedComplete && (
              <g>
                <circle
                  cx={currentTargetStart.x}
                  cy={currentTargetStart.y}
                  r="4.2"
                  fill="#DC2626"
                  opacity="0.9"
                />
                <text
                  x={currentTargetStart.x}
                  y={currentTargetStart.y + 1.4}
                  textAnchor="middle"
                  fontSize="4.2"
                  fontWeight="bold"
                  fill="#FFFFFF"
                >
                  {completedStrokes + 1}
                </text>
              </g>
            )}

          {/* Freehand Strokes (when offline without KanjiVG) */}
          {!strokeData &&
            freehandStrokes.map((pts, idx) => (
              <path
                key={`fh-${idx}`}
                d={pointsToSvgPath(pts)}
                fill="none"
                stroke="#1C1917"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

          {/* Live Active User Pointer Trail */}
          {currentStroke.length > 1 && (
            <path
              d={pointsToSvgPath(currentStroke)}
              fill="none"
              stroke="#4F46E5"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {loading && (
          <div className="absolute top-2.5 right-3 text-[10px] font-semibold text-stone-400">
            Loading strokes...
          </div>
        )}
      </div>

      {/* Status / Feedback Strip */}
      <div className="flex items-center justify-between max-w-[300px] mx-auto px-1 min-h-[24px]">
        <span className="text-xs font-semibold text-stone-500">
          {strokeData
            ? `Strokes: ${completedStrokes} / ${totalStrokes}`
            : loading
            ? 'Checking stroke guide...'
            : 'Freehand trace mode'}
        </span>
        {feedback && (
          <span
            className={`text-xs font-semibold ${
              feedback.type === 'ok'
                ? 'text-emerald-700'
                : feedback.type === 'hint'
                ? 'text-indigo-700'
                : 'text-rose-600'
            }`}
          >
            {feedback.text}
          </span>
        )}
      </div>

      {/* Pad Toolbar */}
      <div className="grid grid-cols-4 gap-2 max-w-[300px] mx-auto">
        <button
          type="button"
          onClick={() => setShowGuide((g) => !g)}
          className={`min-h-[40px] rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 transition ${
            showGuide
              ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
              : 'bg-white border-stone-200 text-stone-600'
          }`}
        >
          {showGuide ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>Guide</span>
        </button>

        <button
          type="button"
          disabled={!strokeData}
          onClick={() => {
            if (!strokeData) return;
            setAnimatingIdx(0);
          }}
          className="min-h-[40px] rounded-xl border border-stone-200 bg-white disabled:opacity-40 text-stone-700 hover:bg-stone-50 text-xs font-semibold flex items-center justify-center gap-1 transition"
        >
          <Play className="w-3.5 h-3.5 text-indigo-600" />
          <span>Demo</span>
        </button>

        <button
          type="button"
          onClick={handleUndo}
          className="min-h-[40px] rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-semibold flex items-center justify-center gap-1 transition"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={handleClear}
          className="min-h-[40px] rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 text-xs font-semibold flex items-center justify-center gap-1 transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Clear</span>
        </button>
      </div>

      {!strokeData && !loading && freehandStrokes.length > 0 && (
        <div className="max-w-[300px] mx-auto">
          <button
            type="button"
            onClick={() => {
              if (!completedFiredRef.current) {
                completedFiredRef.current = true;
                onPracticeCompleted();
              }
              setFeedback({ type: 'ok', text: 'Marked as practiced!' });
            }}
            className="w-full min-h-[40px] rounded-xl bg-emerald-700 text-white text-xs font-semibold"
          >
            Mark Writing Practiced
          </button>
        </div>
      )}
    </div>
  );
};
