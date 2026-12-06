import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  Lock,
  MapPin,
  Sparkles,
} from 'lucide-react';
import type {
  RoadmapActionTarget,
  RoadmapCheckpoint,
  RoadmapSummary,
} from '../lib/roadmap';
import type { JLPTLevel } from '../types';

interface RoadmapViewProps {
  summary: RoadmapSummary;
  activeJlpt: JLPTLevel;
  hasApiKey: boolean;
  onNavigateAction: (target: RoadmapActionTarget) => void;
}

export const RoadmapView: React.FC<RoadmapViewProps> = ({
  summary,
  activeJlpt,
  hasApiKey,
  onNavigateAction,
}) => {
  const currentCp = summary.checkpoints[summary.currentCheckpointIndex];
  const [filterLevel, setFilterLevel] = useState<'active' | JLPTLevel>('active');
  const [expandedId, setExpandedId] = useState<string>(
    currentCp?.id ?? summary.checkpoints[0]?.id ?? ''
  );

  const visibleCheckpoints =
    filterLevel === 'active'
      ? summary.checkpoints
      : summary.allCheckpoints.filter((cp) => cp.jlpt === filterLevel);

  const toggleExpand = (cp: RoadmapCheckpoint) => {
    setExpandedId((prev) => (prev === cp.id ? '' : cp.id));
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <div className="pt-1 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-stone-900">JLPT Roadmap</h1>
          <p className="text-xs text-stone-500">
            Dynamic checkpoints from N5 toward JLPT {summary.targetJlpt}
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
          Current: {activeJlpt}
        </span>
      </div>

      {/* Hero Summary Card */}
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
              Checkpoint {summary.currentCheckpointIndex + 1} of{' '}
              {summary.checkpoints.length}
            </span>
            <h2 className="text-lg font-bold text-stone-900 mt-0.5">
              {currentCp?.title ?? 'JLPT N1 Summit'}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {currentCp?.subtitle}
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="text-2xl font-bold text-indigo-700">
              {summary.targetPercent}%
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-stone-400">
              To {summary.targetJlpt}
            </span>
          </div>
        </div>

        <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-600 to-emerald-600 rounded-full transition-all duration-500"
            style={{ width: `${summary.targetPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="bg-stone-50 rounded-2xl py-2 px-1 border border-stone-200/60">
            <p className="text-base font-bold text-stone-900">
              {summary.stats.knownWords}
            </p>
            <p className="text-[10px] text-stone-500">Words</p>
          </div>
          <div className="bg-stone-50 rounded-2xl py-2 px-1 border border-stone-200/60">
            <p className="text-base font-bold text-indigo-700">
              {summary.stats.knownKanji}
            </p>
            <p className="text-[10px] text-stone-500">Kanji</p>
          </div>
          <div className="bg-stone-50 rounded-2xl py-2 px-1 border border-stone-200/60">
            <p className="text-base font-bold text-violet-700">
              {summary.stats.grammarCompleted}/{summary.stats.totalGrammar}
            </p>
            <p className="text-[10px] text-stone-500">Grammar</p>
          </div>
          <div className="bg-stone-50 rounded-2xl py-2 px-1 border border-stone-200/60">
            <p className="text-base font-bold text-emerald-700">
              {summary.stats.strokePracticedKanji}
            </p>
            <p className="text-[10px] text-stone-500">Written</p>
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['active', 'Active Path'],
            ['N5', 'N5'],
            ['N4', 'N4'],
            ['N3', 'N3'],
            ['N2', 'N2'],
            ['N1', 'N1'],
          ] as const
        ).map(([key, label]) => {
          const selected = filterLevel === key;
          const isUnlocked =
            key === 'active' || summary.unlockedLevels.includes(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilterLevel(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 transition flex items-center gap-1 ${
                selected
                  ? 'bg-indigo-700 text-white border-indigo-700'
                  : 'bg-white text-stone-600 border-stone-200 hover:border-indigo-300'
              }`}
            >
              {!isUnlocked && <Lock className="w-3 h-3 opacity-70" />}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Vertical Checkpoint Path */}
      <div className="relative pl-1">
        {visibleCheckpoints.map((cp, idx) => {
          const isLast = idx === visibleCheckpoints.length - 1;
          const isExpanded = expandedId === cp.id;
          const isCompleted = cp.status === 'completed';
          const isCurrent = cp.status === 'current';

          const lineColor = isCompleted
            ? 'bg-emerald-500'
            : isCurrent
            ? 'bg-indigo-300'
            : 'border-l-2 border-dashed border-stone-300 bg-transparent';

          return (
            <div key={cp.id} className="relative flex gap-3.5 pb-4">
              {/* Vertical Rail & Node */}
              <div className="flex flex-col items-center shrink-0">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center border-2 z-10 transition ${
                    isCompleted
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                      : isCurrent
                      ? 'bg-indigo-700 border-indigo-200 ring-4 ring-indigo-100 text-white shadow-sm'
                      : 'bg-white border-stone-300 text-stone-400'
                  }`}
                >
                  {isCompleted ? (
                    <Check className="w-4 h-4 stroke-[2.8]" />
                  ) : isCurrent ? (
                    <MapPin className="w-4 h-4" />
                  ) : isLast ? (
                    <Flag className="w-4 h-4" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                </div>
                {!isLast && <div className={`w-0.5 flex-1 mt-1 ${lineColor}`} />}
              </div>

              {/* Checkpoint Card */}
              <div
                className={`flex-1 rounded-2xl border transition overflow-hidden ${
                  isCurrent
                    ? 'bg-white border-indigo-300 shadow-sm'
                    : isCompleted
                    ? 'bg-white/90 border-emerald-200/80'
                    : 'bg-white/70 border-stone-200/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(cp)}
                  className="w-full text-left p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                            isCompleted
                              ? 'bg-emerald-100 text-emerald-800'
                              : isCurrent
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-stone-100 text-stone-500'
                          }`}
                        >
                          {cp.badge}
                        </span>
                        <span className="text-xs font-bold text-stone-400">
                          #{cp.order}
                        </span>
                      </div>
                      <h3 className="font-bold text-sm text-stone-900 mt-1">
                        {cp.title}
                      </h3>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {cp.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      <span
                        className={`text-xs font-bold ${
                          isCompleted
                            ? 'text-emerald-700'
                            : isCurrent
                            ? 'text-indigo-700'
                            : 'text-stone-400'
                        }`}
                      >
                        {cp.percent}%
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-stone-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-stone-400" />
                      )}
                    </div>
                  </div>

                  <div className="h-1.5 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isCompleted
                          ? 'bg-emerald-500'
                          : isCurrent
                          ? 'bg-indigo-600'
                          : 'bg-stone-300'
                      }`}
                      style={{ width: `${cp.percent}%` }}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-stone-100 space-y-3">
                    {/* Requirements */}
                    <div className="space-y-1.5">
                      {cp.requirements.map((req) => (
                        <div
                          key={req.label}
                          className="flex items-center justify-between text-xs"
                        >
                          <span
                            className={
                              req.done
                                ? 'text-emerald-700 font-medium flex items-center gap-1.5'
                                : 'text-stone-600 flex items-center gap-1.5'
                            }
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                req.done ? 'bg-emerald-500' : 'bg-stone-300'
                              }`}
                            />
                            {req.label}
                          </span>
                          <span className="font-semibold text-stone-700">
                            {req.current} / {req.target}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Concrete Next Items Preview */}
                    {(cp.remainingKanjiPreview.length > 0 ||
                      cp.remainingWordsPreview.length > 0) && (
                      <div className="bg-stone-50 rounded-xl p-2.5 border border-stone-200/60 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          Up Next in This Checkpoint
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {cp.remainingKanjiPreview.map((ch) => (
                            <span
                              key={ch}
                              className="px-2 py-0.5 rounded-lg bg-white border border-stone-200 font-jp text-xs font-bold text-indigo-800"
                            >
                              {ch}
                            </span>
                          ))}
                          {cp.remainingWordsPreview.map((w) => (
                            <span
                              key={w}
                              className="px-2 py-0.5 rounded-lg bg-white border border-stone-200 font-jp text-xs text-stone-700"
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Direct Action Button */}
                    {cp.actionTarget === 'ai-replenish' && !hasApiKey ? (
                      <p className="text-[11px] text-stone-500">
                        Add a Gemini API key in Settings or add custom N4 cards in the Bank to unlock the N4 Summit pack.
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigateAction(cp.actionTarget)}
                        className={`w-full min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                          isCurrent
                            ? 'bg-indigo-700 hover:bg-indigo-800 text-white'
                            : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
                        }`}
                      >
                        {cp.actionTarget === 'ai-replenish' && (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{cp.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!summary.unlockedLevels.includes('N1') && filterLevel === 'active' && (
        <p className="text-center text-xs text-stone-400 px-4">
          Next JLPT tier unfolds automatically as you complete checkpoints (or preview N3–N1 above).
        </p>
      )}
    </div>
  );
};
