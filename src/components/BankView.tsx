import React, { useMemo, useState } from 'react';
import { Loader2, Plus, Search, Sparkles, Volume2, X } from 'lucide-react';
import { speakJapaneseNative } from '../lib/audio';
import { formatWordForKnownKanji } from '../lib/orthography';
import { JLPT_ORDER } from '../lib/srs';
import type {
  ItemStatus,
  JLPTLevel,
  KanjiItem,
  NameExample,
  WordItem,
} from '../types';

interface BankViewProps {
  words: WordItem[];
  kanji: KanjiItem[];
  nameDrills: NameExample[];
  activeJlpt: JLPTLevel;
  hasApiKey: boolean;
  isSyncing: boolean;
  onChangeWordStatus: (id: string, status: ItemStatus) => void;
  onChangeKanjiStatus: (id: string, status: ItemStatus) => void;
  onAddWord: (input: {
    kanjiForm: string;
    kana: string;
    meaning: string;
    pos: string;
    jlpt: JLPTLevel;
  }) => void;
  onAddKanji: (input: {
    char: string;
    meanings: string[];
    onyomi: string[];
    kunyomi: string[];
    jlpt: JLPTLevel;
  }) => void;
  onReplenishWithAi: () => Promise<void>;
}

const NEXT_STATUS: Record<ItemStatus, ItemStatus> = {
  unseen: 'learning',
  learning: 'known',
  known: 'unseen',
};

const STATUS_BADGE_STYLE: Record<ItemStatus, string> = {
  known: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  learning: 'bg-amber-100 text-amber-800 border-amber-200',
  unseen: 'bg-stone-100 text-stone-600 border-stone-200',
};

export const BankView: React.FC<BankViewProps> = ({
  words,
  kanji,
  nameDrills,
  activeJlpt,
  hasApiKey,
  isSyncing,
  onChangeWordStatus,
  onChangeKanjiStatus,
  onAddWord,
  onAddKanji,
  onReplenishWithAi,
}) => {
  const [tab, setTab] = useState<'words' | 'kanji' | 'names'>('words');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [jlptFilter, setJlptFilter] = useState<'all' | JLPTLevel>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // Add item form state
  const [newMain, setNewMain] = useState('');
  const [newSub, setNewSub] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newJlpt, setNewJlpt] = useState<JLPTLevel>(activeJlpt);

  const knownKanjiSet = useMemo(
    () => new Set(kanji.filter((k) => k.status === 'known').map((k) => k.char)),
    [kanji]
  );

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return words.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (jlptFilter !== 'all' && w.jlpt !== jlptFilter) return false;
      if (!q) return true;
      return (
        w.kanjiForm.includes(q) ||
        w.kana.includes(q) ||
        w.meaning.toLowerCase().includes(q)
      );
    });
  }, [words, query, statusFilter, jlptFilter]);

  const filteredKanji = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kanji.filter((k) => {
      if (statusFilter !== 'all' && k.status !== statusFilter) return false;
      if (jlptFilter !== 'all' && k.jlpt !== jlptFilter) return false;
      if (!q) return true;
      return (
        k.char.includes(q) ||
        k.meanings.some((m) => m.toLowerCase().includes(q)) ||
        k.onyomi.some((o) => o.includes(q)) ||
        k.kunyomi.some((ku) => ku.includes(q))
      );
    });
  }, [kanji, query, statusFilter, jlptFilter]);

  const filteredNames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nameDrills.filter((n) => {
      if (jlptFilter !== 'all' && n.jlpt !== jlptFilter) return false;
      if (!q) return true;
      return (
        n.kanji.includes(q) ||
        n.reading.includes(q) ||
        n.english.toLowerCase().includes(q)
      );
    });
  }, [nameDrills, query, jlptFilter]);

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMain.trim() || !newMeaning.trim()) return;
    if (tab === 'kanji') {
      onAddKanji({
        char: newMain.trim().slice(0, 1),
        meanings: newMeaning.split(',').map((s) => s.trim()).filter(Boolean),
        onyomi: [],
        kunyomi: newSub ? [newSub.trim()] : [],
        jlpt: newJlpt,
      });
    } else {
      onAddWord({
        kanjiForm: newMain.trim(),
        kana: newSub.trim() || newMain.trim(),
        meaning: newMeaning.trim(),
        pos: 'noun',
        jlpt: newJlpt,
      });
    }
    setNewMain('');
    setNewSub('');
    setNewMeaning('');
    setShowAddModal(false);
  };

  const wordCounts = useMemo(
    () => ({
      known: words.filter((w) => w.status === 'known').length,
      learning: words.filter((w) => w.status === 'learning').length,
      unseen: words.filter((w) => w.status === 'unseen').length,
    }),
    [words]
  );

  const kanjiCounts = useMemo(
    () => ({
      known: kanji.filter((k) => k.status === 'known').length,
      learning: kanji.filter((k) => k.status === 'learning').length,
      unseen: kanji.filter((k) => k.status === 'unseen').length,
    }),
    [kanji]
  );

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-xl font-bold text-stone-900">Word &amp; Kanji Bank</h1>
          <p className="text-xs text-stone-500">
            Words ({wordCounts.known} known) · Kanji ({kanjiCounts.known} known)
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {hasApiKey && (
            <button
              disabled={isSyncing}
              onClick={() => void onReplenishWithAi()}
              className="px-2.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center gap-1"
            >
              {isSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Replenish</span>
            </button>
          )}
          <button
            onClick={() => setShowAddModal(true)}
            className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center"
            aria-label="Add custom item"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bank Sub-Tabs */}
      <div className="bg-stone-200/70 p-1 rounded-2xl grid grid-cols-3 gap-1">
        {(
          [
            ['words', `Words (${words.length})`],
            ['kanji', `Kanji (${kanji.length})`],
            ['names', `Names (${nameDrills.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`min-h-[38px] rounded-xl text-xs font-semibold transition ${
              tab === k
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${tab}...`}
            className="w-full min-h-[42px] pl-9 pr-4 rounded-2xl bg-white border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          {tab !== 'names' ? (
            <div className="flex items-center gap-1">
              {(['all', 'known', 'learning', 'unseen'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold capitalize border ${
                    statusFilter === s
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-600 border-stone-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs text-stone-500">Stations &amp; surnames</span>
          )}

          <select
            value={jlptFilter}
            onChange={(e) => setJlptFilter(e.target.value as 'all' | JLPTLevel)}
            className="px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-white border border-stone-200 text-stone-700"
          >
            <option value="all">All JLPT</option>
            {JLPT_ORDER.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Item Lists */}
      {tab === 'words' && (
        <div className="space-y-2">
          <p className="text-[11px] text-stone-400 px-1">
            Tap any status badge to switch Known ↔ Learning ↔ Unseen.
          </p>
          {filteredWords.slice(0, 80).map((w) => {
            const formatted = formatWordForKnownKanji(w, knownKanjiSet);
            return (
              <div
                key={w.id}
                className="bg-white rounded-2xl border border-stone-200/80 px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="font-jp font-bold text-base text-stone-900">
                      {formatted.display}
                    </span>
                    {formatted.hasUnknownKanji && (
                      <span className="font-jp text-xs text-stone-400">
                        [{w.kanjiForm}]
                      </span>
                    )}
                    <span className="font-jp text-xs text-indigo-700">
                      {w.kana}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 truncate mt-0.5">
                    {w.meaning}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => void speakJapaneseNative(w.kana)}
                    className="w-8 h-8 rounded-lg bg-stone-50 text-stone-500 hover:text-indigo-700 flex items-center justify-center"
                    aria-label="Speak"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() =>
                      onChangeWordStatus(w.id, NEXT_STATUS[w.status])
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold capitalize ${STATUS_BADGE_STYLE[w.status]}`}
                  >
                    {w.status}
                  </button>
                </div>
              </div>
            );
          })}
          {filteredWords.length > 80 && (
            <p className="text-center text-xs text-stone-400 py-2">
              Showing first 80 of {filteredWords.length} matches — narrow with search.
            </p>
          )}
        </div>
      )}

      {tab === 'kanji' && (
        <div className="space-y-2">
          <p className="text-[11px] text-stone-400 px-1">
            Only Kanji marked Known appear as kanji in daily readings.
          </p>
          {filteredKanji.map((k) => (
            <div
              key={k.id}
              className="bg-white rounded-2xl border border-stone-200/80 px-3.5 py-3 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-stone-50 border border-stone-200/70 flex items-center justify-center font-jp text-2xl font-bold text-stone-900 shrink-0">
                  {k.char}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-stone-900 truncate">
                    {k.meanings.join(', ')}
                  </p>
                  <p className="font-jp text-xs text-stone-500 truncate">
                    {[...k.onyomi, ...k.kunyomi].join('・')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-bold text-stone-400">
                  {k.jlpt}
                </span>
                <button
                  onClick={() =>
                    onChangeKanjiStatus(k.id, NEXT_STATUS[k.status])
                  }
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold capitalize ${STATUS_BADGE_STYLE[k.status]}`}
                >
                  {k.status}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'names' && (
        <div className="space-y-2">
          {filteredNames.map((n) => (
            <div
              key={n.id}
              className="bg-white rounded-2xl border border-stone-200/80 px-3.5 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-jp font-bold text-base text-stone-900">
                    {n.kanji}
                  </span>
                  <span className="font-jp text-xs text-indigo-700">
                    {n.reading}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] uppercase font-bold">
                    {n.kind}
                  </span>
                </div>
                <p className="text-xs text-stone-500 truncate mt-0.5">
                  {n.english}
                </p>
              </div>

              <button
                onClick={() => void speakJapaneseNative(n.reading)}
                className="w-8 h-8 rounded-lg bg-stone-50 text-stone-500 hover:text-indigo-700 flex items-center justify-center shrink-0"
                aria-label="Speak name"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add Custom Item Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleCreateItem}
            className="bg-white w-full max-w-md rounded-3xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-stone-900">
                Add Custom {tab === 'kanji' ? 'Kanji' : 'Word'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <input
                required
                value={newMain}
                onChange={(e) => setNewMain(e.target.value)}
                placeholder={
                  tab === 'kanji' ? 'Kanji character (e.g. 旅)' : 'Word in kanji/kana (e.g. 図書館)'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 font-jp text-sm"
              />
              <input
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                placeholder={
                  tab === 'kanji' ? 'Reading (e.g. たび)' : 'Hiragana reading (e.g. としょかん)'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 font-jp text-sm"
              />
              <input
                required
                value={newMeaning}
                onChange={(e) => setNewMeaning(e.target.value)}
                placeholder="English meaning"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm"
              />
              <select
                value={newJlpt}
                onChange={(e) => setNewJlpt(e.target.value as JLPTLevel)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm bg-white"
              >
                {JLPT_ORDER.map((l) => (
                  <option key={l} value={l}>
                    JLPT {l}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-2xl bg-indigo-700 text-white font-semibold text-sm"
            >
              Add to Study Queue
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
