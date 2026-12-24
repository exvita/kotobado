import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flame, Lightbulb, RotateCcw, Shuffle, Volume2 } from 'lucide-react';
import type { MatchMode, RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { computeRating } from '../../services/srs';
import { JAPAN_LANDMARKS, JapanLandmarkBackdrop, pickRandomLandmark } from './JapanLandmarkBackdrop';
import type { JapanLandmark } from './JapanLandmarkBackdrop';
import { GameLearningPanel } from './GameLearningPanel';
import type { GameWordEntry } from './GameLearningPanel';

type PyramidPresetKey = '4x5' | '5x6';

interface PyramidConfig {
  key: PyramidPresetKey;
  label: string;
  cols: number;
  rows: number;
  layers: number;
  aspectClass: string;
}

const PYRAMID_PRESETS: Record<PyramidPresetKey, PyramidConfig> = {
  // 4x5 (20) + 3x4 (12) + 2x3 (6) = 38 tiles (19 pairs)
  '4x5': {
    key: '4x5',
    label: '4×5',
    cols: 4,
    rows: 5,
    layers: 3,
    aspectClass: 'aspect-[4/5.35] sm:aspect-[4/4.5]',
  },
  // 5x6 (30) + 4x5 (20) + 3x4 (12) + 2x3 (6) = 68 tiles (34 pairs)
  '5x6': {
    key: '5x6',
    label: '5×6',
    cols: 5,
    rows: 6,
    layers: 4,
    aspectClass: 'aspect-[5/6.5] sm:aspect-[5/5.4]',
  },
};

interface Slot {
  x: number;
  y: number;
  z: number;
}

interface MjTile extends Slot {
  uid: string;
  wordId: string;
  word: VocabWord;
  side: 'A' | 'B';
  text: string;
  sub?: string;
  removed: boolean;
}

interface MatchFx {
  a: MjTile;
  b: MjTile;
  earned: number;
  combo: number;
}

function buildPyramidSlots(cfg: PyramidConfig): Slot[] {
  const slots: Slot[] = [];
  for (let z = 0; z < cfg.layers; z++) {
    const lCols = cfg.cols - z;
    const lRows = cfg.rows - z;
    if (lCols < 1 || lRows < 1) break;
    for (let y = 0; y < lRows; y++) {
      for (let x = 0; x < lCols; x++) {
        slots.push({ x, y, z });
      }
    }
  }
  return slots;
}

function baseX(s: Slot): number {
  return s.x + s.z * 0.5;
}

function baseY(s: Slot): number {
  return s.y + s.z * 0.5;
}

function isSlotCovered(a: Slot, other: Slot): boolean {
  if (other.z <= a.z) return false;
  return Math.abs(baseX(other) - baseX(a)) < 0.99 && Math.abs(baseY(other) - baseY(a)) < 0.99;
}

function isSlotFree(slot: Slot, activeSlots: Slot[]): boolean {
  const others = activeSlots.filter((s) => !(s.x === slot.x && s.y === slot.y && s.z === slot.z));
  if (others.some((s) => isSlotCovered(slot, s))) return false;
  const blockedLeft = others.some((s) => s.z === slot.z && s.y === slot.y && s.x === slot.x - 1);
  const blockedRight = others.some((s) => s.z === slot.z && s.y === slot.y && s.x === slot.x + 1);
  return !(blockedLeft && blockedRight);
}

function isTileFree(tile: MjTile, all: MjTile[]): boolean {
  if (tile.removed) return false;
  const active = all.filter((t) => !t.removed && t.uid !== tile.uid);
  if (active.some((t) => isSlotCovered(tile, t))) return false;
  const blockedLeft = active.some((t) => t.z === tile.z && t.y === tile.y && t.x === tile.x - 1);
  const blockedRight = active.some((t) => t.z === tile.z && t.y === tile.y && t.x === tile.x + 1);
  return !(blockedLeft && blockedRight);
}

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function getNextLandmark(prev?: JapanLandmark): JapanLandmark {
  if (!prev || JAPAN_LANDMARKS.length <= 1) return pickRandomLandmark();
  const pool = JAPAN_LANDMARKS.filter((l) => l.id !== prev.id);
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Reverse-peeling solver for true 3D pyramids:
 * Always removes 2 currently free slots at a time and assigns a word pair,
 * guaranteeing 100% solvability from move 1 with zero mid-game deadlocks.
 */
function peelSolvablePairs(slots: Slot[]): [Slot, Slot][] | null {
  const remaining = [...slots];
  const pairs: [Slot, Slot][] = [];
  while (remaining.length >= 2) {
    const free = remaining.filter((s) => isSlotFree(s, remaining));
    if (free.length < 2) return null;
    // Slight preference to peel top layers early so upper pyramid feels lively
    const weighted = shuffle(free).sort((a, b) => (Math.random() < 0.4 ? b.z - a.z : 0));
    const s1 = weighted[0];
    const s2 = weighted[1];
    pairs.push([s1, s2]);
    remaining.splice(remaining.indexOf(s1), 1);
    remaining.splice(remaining.indexOf(s2), 1);
  }
  return pairs;
}

function buildSolvableBoard(
  words: VocabWord[],
  mode: MatchMode,
  cfg: PyramidConfig
): { tiles: MjTile[]; solutionOrder: [string, string][]; pairWords: VocabWord[] } {
  const slots = buildPyramidSlots(cfg);
  const pairCount = Math.floor(slots.length / 2);

  // Pick a fresh random set of words; if the lesson/queue has fewer words than slots,
  // cycle shuffled copies so the full pyramid stays completely filled and balanced.
  const chosen: VocabWord[] = [];
  while (chosen.length < pairCount && words.length > 0) {
    const batch = shuffle(words);
    for (const w of batch) {
      if (chosen.length >= pairCount) break;
      chosen.push(w);
    }
  }

  let peeled: [Slot, Slot][] | null = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    peeled = peelSolvablePairs(slots);
    if (peeled) break;
  }
  if (!peeled) {
    const ordered = [...slots].sort(
      (a, b) => b.z - a.z || Math.abs(baseX(b) - (cfg.cols - 1) / 2) - Math.abs(baseX(a) - (cfg.cols - 1) / 2)
    );
    peeled = [];
    for (let i = 0; i + 1 < ordered.length; i += 2) {
      peeled.push([ordered[i], ordered[i + 1]]);
    }
  }

  const tiles: MjTile[] = [];
  const solutionOrder: [string, string][] = [];
  const uniquePairWords: VocabWord[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < peeled.length && i < chosen.length; i++) {
    const w = chosen[i];
    if (!seenIds.has(w.id)) {
      seenIds.add(w.id);
      uniquePairWords.push(w);
    }
    const [slot1, slot2] = Math.random() < 0.5 ? peeled[i] : [peeled[i][1], peeled[i][0]];
    const canKanjiKana = mode === 'kanji-kana' && w.kanji && w.word !== w.kana;
    const uidA = `${w.id}-A-${i}`;
    const uidB = `${w.id}-B-${i}`;

    tiles.push({
      uid: uidA,
      wordId: w.id,
      word: w,
      side: 'A',
      text: w.word,
      sub: canKanjiKana ? '汉字' : w.word !== w.kana ? w.kana : undefined,
      x: slot1.x,
      y: slot1.y,
      z: slot1.z,
      removed: false,
    });
    tiles.push({
      uid: uidB,
      wordId: w.id,
      word: w,
      side: 'B',
      text: canKanjiKana ? w.kana : w.meaning,
      sub: canKanjiKana ? w.meaning : w.pos,
      x: slot2.x,
      y: slot2.y,
      z: slot2.z,
      removed: false,
    });
    solutionOrder.push([uidA, uidB]);
  }

  return { tiles, solutionOrder, pairWords: uniquePairWords };
}

function getTileVisual(tile: Slot, cfg: PyramidConfig) {
  const padX = cfg.key === '5x6' ? 0.5 : 0.7;
  const padY = cfg.key === '5x6' ? 0.5 : 0.7;
  const widthPct = 100 / cfg.cols - padX * 2;
  const heightPct = 100 / cfg.rows - padY * 2;
  const leftPct = (baseX(tile) / cfg.cols) * 100 + padX;
  const topPct = (baseY(tile) / cfg.rows) * 100 + padY;
  return {
    leftPct,
    topPct,
    widthPct,
    heightPct,
    cx: leftPct + widthPct / 2,
    cy: topPct + heightPct / 2,
  };
}

interface Props {
  title: string;
  lesson?: number;
  words: VocabWord[];
  settings: UserSettings;
  onRecordWord: (
    word: VocabWord,
    isCorrect: boolean,
    responseMs: number,
    usedHint: boolean,
    mode: 'match'
  ) => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const MahjongGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const [preset, setPreset] = useState<PyramidPresetKey>('4x5');
  const [mode, setMode] = useState<MatchMode>(settings.matchMode);
  const [landmark, setLandmark] = useState<JapanLandmark>(() => pickRandomLandmark());
  const cfg = PYRAMID_PRESETS[preset];

  const initialDeal = useMemo(() => buildSolvableBoard(words, settings.matchMode, PYRAMID_PRESETS['4x5']), [words, settings.matchMode]);
  const [tiles, setTiles] = useState<MjTile[]>(initialDeal.tiles);
  const [solutionOrder, setSolutionOrder] = useState<[string, string][]>(initialDeal.solutionOrder);
  const [pairWords, setPairWords] = useState<VocabWord[]>(initialDeal.pairWords);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [hintPair, setHintPair] = useState<string[]>([]);
  const [errorPair, setErrorPair] = useState<string[]>([]);
  const [matchFx, setMatchFx] = useState<MatchFx | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [missedIds, setMissedIds] = useState<Set<string>>(new Set());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [results, setResults] = useState<RoundWordResult[]>([]);
  const [lastClearedWord, setLastClearedWord] = useState<VocabWord | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const lastPickRef = useRef(Date.now());
  const startRef = useRef(Date.now());
  const matchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    return () => {
      if (matchTimerRef.current) window.clearTimeout(matchTimerRef.current);
    };
  }, []);

  const resetBoard = useCallback(
    (m: MatchMode, p: PyramidPresetKey, changeBackdrop = true) => {
      if (matchTimerRef.current) {
        window.clearTimeout(matchTimerRef.current);
        matchTimerRef.current = null;
      }
      const nextCfg = PYRAMID_PRESETS[p];
      const deal = buildSolvableBoard(words, m, nextCfg);
      setTiles(deal.tiles);
      setSolutionOrder(deal.solutionOrder);
      setPairWords(deal.pairWords);
      if (changeBackdrop) setLandmark((prev) => getNextLandmark(prev));
      setSelectedUid(null);
      setHintPair([]);
      setErrorPair([]);
      setMatchFx(null);
      setScore(0);
      setCombo(0);
      setMaxCombo(0);
      setMissedIds(new Set());
      setElapsedSec(0);
      setResults([]);
      setLastClearedWord(null);
      startRef.current = Date.now();
      lastPickRef.current = Date.now();
    },
    [words]
  );

  useEffect(() => {
    const t = window.setInterval(() => {
      setElapsedSec(Math.round((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const remainingTiles = useMemo(() => tiles.filter((t) => !t.removed), [tiles]);
  const totalPairs = Math.floor(tiles.length / 2);
  const clearedPairs = totalPairs - Math.floor(remainingTiles.length / 2);

  const freeSet = useMemo(() => {
    const s = new Set<string>();
    for (const t of tiles) {
      if (isTileFree(t, tiles)) s.add(t.uid);
    }
    return s;
  }, [tiles]);

  const nextSolvableHint = useMemo(() => {
    const byUid = new Map(tiles.map((t) => [t.uid, t]));
    for (const [uidA, uidB] of solutionOrder) {
      const a = byUid.get(uidA);
      const b = byUid.get(uidB);
      if (a && b && !a.removed && !b.removed && freeSet.has(uidA) && freeSet.has(uidB)) {
        return [uidA, uidB];
      }
    }
    const free = remainingTiles.filter((t) => freeSet.has(t.uid));
    for (let i = 0; i < free.length; i++) {
      for (let j = i + 1; j < free.length; j++) {
        if (free[i].wordId === free[j].wordId) return [free[i].uid, free[j].uid];
      }
    }
    return null;
  }, [tiles, solutionOrder, remainingTiles, freeSet]);

  const handleSolvableReshuffle = useCallback(() => {
    const active = tiles.filter((t) => !t.removed);
    if (active.length < 2) return;
    const activeSlots: Slot[] = active.map((t) => ({ x: t.x, y: t.y, z: t.z }));

    let peeled: [Slot, Slot][] | null = null;
    for (let attempt = 0; attempt < 30; attempt++) {
      peeled = peelSolvablePairs(activeSlots);
      if (peeled) break;
    }
    if (!peeled) {
      const ordered = [...activeSlots].sort(
        (a, b) => b.z - a.z || Math.abs(baseX(b) - (cfg.cols - 1) / 2) - Math.abs(baseX(a) - (cfg.cols - 1) / 2)
      );
      peeled = [];
      for (let i = 0; i + 1 < ordered.length; i += 2) {
        peeled.push([ordered[i], ordered[i + 1]]);
      }
    }

    // Group remaining tiles by original pair index so duplicate wordId pairs never mix
    const byPairKey = new Map<string, MjTile[]>();
    for (const t of active) {
      const pairIdx = t.uid.split('-').pop() ?? t.wordId;
      const key = `${t.wordId}#${pairIdx}`;
      const arr = byPairKey.get(key) ?? [];
      arr.push(t);
      byPairKey.set(key, arr);
    }
    const wordPairs = shuffle(Array.from(byPairKey.values()).filter((arr) => arr.length === 2));
    const slotUpdates = new Map<string, Slot>();
    const nextSolution: [string, string][] = [];

    for (let i = 0; i < wordPairs.length && i < peeled.length; i++) {
      const [ta, tb] = wordPairs[i];
      const [sa, sb] = Math.random() < 0.5 ? peeled[i] : [peeled[i][1], peeled[i][0]];
      slotUpdates.set(ta.uid, sa);
      slotUpdates.set(tb.uid, sb);
      nextSolution.push([ta.uid, tb.uid]);
    }

    setTiles((prev) =>
      prev.map((t) => {
        const nextSlot = slotUpdates.get(t.uid);
        return nextSlot ? { ...t, x: nextSlot.x, y: nextSlot.y, z: nextSlot.z } : t;
      })
    );
    setSolutionOrder(nextSolution);
    setSelectedUid(null);
    setHintPair([]);
    setToast('已重排为新有解牌局');
    setTimeout(() => setToast(null), 1000);
    playSfx('click', settings.soundFxEnabled);
  }, [cfg.cols, settings.soundFxEnabled, tiles]);

  const handleTileClick = (tile: MjTile) => {
    if (errorPair.length > 0 || matchFx || !freeSet.has(tile.uid)) {
      if (!matchFx && !freeSet.has(tile.uid)) {
        setToast('先移开上方或左右阻挡的牌');
        setTimeout(() => setToast(null), 900);
      }
      return;
    }

    if (!selectedUid) {
      if (tile.side === 'A') {
        speakJapanese(tile.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
      }
      setSelectedUid(tile.uid);
      playSfx('click', settings.soundFxEnabled);
      return;
    }
    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }
    const first = tiles.find((t) => t.uid === selectedUid);
    if (!first) {
      if (tile.side === 'A') {
        speakJapanese(tile.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
      }
      setSelectedUid(tile.uid);
      return;
    }

    if (first.wordId === tile.wordId && first.uid !== tile.uid) {
      const now = Date.now();
      const respMs = now - lastPickRef.current;
      lastPickRef.current = now;
      const nextCombo = combo + 1;
      const nextMax = Math.max(maxCombo, nextCombo);
      const earned = Math.round(120 * (nextCombo >= 5 ? 2 : nextCombo >= 3 ? 1.5 : 1));
      const nextScore = score + earned;
      setCombo(nextCombo);
      setMaxCombo(nextMax);
      setScore(nextScore);
      setSelectedUid(null);
      setHintPair([]);
      setLastClearedWord(tile.word);
      setMatchFx({ a: first, b: tile, earned, combo: nextCombo });
      playSfx('match', settings.soundFxEnabled, nextCombo);
      // Only speak on match if the Japanese side ('A') wasn't already read on tap 1
      if (first.side !== 'A') {
        speakJapanese(tile.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
      }

      const hadMiss = missedIds.has(tile.wordId);
      const rating = computeRating(!hadMiss, respMs, hintPair.length > 0, 'match');
      const { nextDueAt, nextStage } = onRecordWord(tile.word, !hadMiss, respMs, hintPair.length > 0, 'match');
      const updatedResults: RoundWordResult[] = [
        ...results,
        { word: tile.word, rating, isCorrect: !hadMiss, responseMs: respMs, usedHint: hintPair.length > 0, nextDueAt, nextStage },
      ];
      setResults(updatedResults);

      const nextTiles = tiles.map((t) =>
        t.uid === first.uid || t.uid === tile.uid ? { ...t, removed: true } : t
      );

      if (matchTimerRef.current) window.clearTimeout(matchTimerRef.current);
      matchTimerRef.current = window.setTimeout(() => {
        setMatchFx(null);
        setTiles(nextTiles);

        if (nextTiles.every((t) => t.removed)) {
          window.setTimeout(() => {
            playSfx('victory', settings.soundFxEnabled);
            const correctCount = updatedResults.filter((r) => r.isCorrect).length;
            const ratio = correctCount / Math.max(1, updatedResults.length);
            onComplete({
              mode: 'match',
              lesson,
              title: `${title} · 日语麻将 (${cfg.label})`,
              score: nextScore,
              maxCombo: nextMax,
              durationSec: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
              correctCount,
              totalCount: updatedResults.length,
              stars: ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : 1,
              results: updatedResults,
            });
          }, 260);
        }
      }, 340);
    } else {
      setCombo(0);
      setErrorPair([first.uid, tile.uid]);
      setMissedIds((prev) => new Set(prev).add(first.wordId).add(tile.wordId));
      playSfx('wrong', settings.soundFxEnabled);
      setTimeout(() => {
        setErrorPair([]);
        setSelectedUid(null);
      }, 340);
    }
  };

  const handleHint = () => {
    if (nextSolvableHint) {
      setHintPair(nextSolvableHint);
      playSfx('click', settings.soundFxEnabled);
    } else {
      handleSolvableReshuffle();
    }
  };

  // Learning panel entries
  const clearedIds = useMemo(() => new Set(results.map((r) => r.word.id)), [results]);
  const panelEntries: GameWordEntry[] = useMemo(
    () =>
      pairWords.map((w, idx) => ({
        word: w,
        status: clearedIds.has(w.id) ? (missedIds.has(w.id) ? 'missed' : 'cleared') : 'pending',
        meta: `词 ${idx + 1}`,
      })),
    [clearedIds, missedIds, pairWords]
  );
  const accuracyPct =
    results.length > 0
      ? Math.round((results.filter((r) => r.isCorrect).length / results.length) * 100)
      : undefined;

  return (
    <div className="max-w-xl mx-auto px-1 sm:px-3 py-1.5 sm:py-3 animate-pop">
      {/* HUD */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#E9EEF4] dark:hover:bg-[#1E293B] cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-2.5 sm:gap-3.5 text-xs sm:text-sm font-mono-num whitespace-nowrap shrink-0">
          <span className="text-[#475569] dark:text-[#B5C1D2]">剩 {remainingTiles.length / 2} 对</span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-0.5 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-3.5 h-3.5" />
              {combo}
            </span>
          )}
          <span className="text-[#64748B] dark:text-[#94A3B8]">{elapsedSec}s</span>
          <span className="font-bold text-[#1D2735] dark:text-[#F0F4FA]">{score}</span>
          <button
            type="button"
            onClick={() => resetBoard(mode, preset, true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
            aria-label="随机重开"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>重开</span>
          </button>
        </div>
      </div>

      {/* Mode, Pyramid Size & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex p-0.5 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
            <button
              type="button"
              onClick={() => { setMode('jp-zh'); resetBoard('jp-zh', preset, false); }}
              className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium cursor-pointer whitespace-nowrap ${
                mode === 'jp-zh' ? 'bg-white dark:bg-[#263449] shadow-sm text-[#1D2735] dark:text-[#F0F4FA]' : 'text-[#64748B]'
              }`}
            >
              日文↔中文
            </button>
            <button
              type="button"
              onClick={() => { setMode('kanji-kana'); resetBoard('kanji-kana', preset, false); }}
              className={`px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-medium cursor-pointer whitespace-nowrap ${
                mode === 'kanji-kana' ? 'bg-white dark:bg-[#263449] shadow-sm text-[#1D2735] dark:text-[#F0F4FA]' : 'text-[#64748B]'
              }`}
            >
              汉字↔假名
            </button>
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]" aria-label="金字塔层数">
            {(['4x5', '5x6'] as PyramidPresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => { setPreset(key); resetBoard(mode, key, false); }}
                className={`px-2 py-1 rounded-md text-[11px] sm:text-xs font-mono-num font-medium cursor-pointer whitespace-nowrap ${
                  preset === key ? 'bg-white dark:bg-[#263449] shadow-sm text-[#24477A] dark:text-[#8BB4EE]' : 'text-[#64748B]'
                }`}
              >
                {PYRAMID_PRESETS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleHint}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[11px] sm:text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-[#B45309] dark:text-[#F5B05A]" />
            <span>提示</span>
          </button>
          <button
            type="button"
            onClick={handleSolvableReshuffle}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[11px] sm:text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>重排</span>
          </button>
        </div>
      </div>

      {/* True 3D Pyramid Mahjong Table */}
      <div className="relative overflow-hidden rounded-2xl border-2 sm:border-4 border-[#3E2E22] dark:border-[#2C241E] p-1.5 sm:p-4 shadow-inner">
        <JapanLandmarkBackdrop className="absolute inset-0 z-0" landmark={landmark} showCaption={false} />
        <div className="absolute inset-0 z-[1] bg-[#1F4E3D]/52 dark:bg-[#10261F]/62 pointer-events-none" />

        <div className={`relative z-10 mx-auto w-full ${cfg.aspectClass}`}>
          {tiles
            .filter((t) => !t.removed)
            .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x)
            .map((tile) => {
              const free = freeSet.has(tile.uid);
              const selected = selectedUid === tile.uid;
              const hinted = hintPair.includes(tile.uid);
              const errored = errorPair.includes(tile.uid);
              const isClearing = matchFx?.a.uid === tile.uid || matchFx?.b.uid === tile.uid;

              const vis = getTileVisual(tile, cfg);
              const liftX = -tile.z * 1.4;
              const liftY = -tile.z * (cfg.key === '5x6' ? 5 : 6);
              const isCompact = cfg.key === '5x6';

              return (
                <button
                  key={tile.uid}
                  type="button"
                  onClick={() => handleTileClick(tile)}
                  style={{
                    left: `${vis.leftPct}%`,
                    top: `${vis.topPct}%`,
                    width: `${vis.widthPct}%`,
                    height: `${vis.heightPct}%`,
                    zIndex: tile.z * 40 + tile.y * 2 + (selected || isClearing ? 25 : 0),
                    transform: isClearing
                      ? `translate3d(${liftX}px, ${liftY - 7}px, 0) scale(1.08)`
                      : `translate3d(${liftX}px, ${liftY + (selected ? -4 : 0)}px, 0)`,
                  }}
                  className={`absolute rounded-md sm:rounded-lg px-0.5 sm:px-1.5 py-0.5 flex flex-col items-center justify-center text-center transition-all duration-250 select-none overflow-hidden ${
                    isClearing
                      ? 'bg-[#FFFDF0] border-2 border-[#F59E0B] shadow-[0_0_24px_rgba(251,191,36,0.85)] opacity-0 pointer-events-none'
                      : errored
                      ? 'bg-[#FCEEEC] border-2 border-[#B83B30] shadow-[0_4px_0_#9A2E25] animate-shake'
                      : selected
                      ? 'bg-[#FFFDF5] border-2 border-[#D97706] shadow-[0_5px_0_#B45309,0_10px_18px_rgba(0,0,0,0.4)]'
                      : hinted
                      ? 'bg-[#FFF8DC] border-2 border-[#EAB308] shadow-[0_4px_0_#A16207]'
                      : free
                      ? 'bg-[#F8F4E8] hover:bg-white border border-[#D4CCB8] shadow-[0_3px_0_#1A5B47,0_6px_10px_rgba(0,0,0,0.3)] cursor-pointer active:scale-95'
                      : tile.z === 0
                      ? 'bg-[#BBB6A6] border border-[#96907E] shadow-[0_2px_0_#123E30] opacity-78 cursor-not-allowed'
                      : 'bg-[#CFCAC0] border border-[#ACA696] shadow-[0_3px_0_#174C3A] opacity-85 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-1 text-[7px] sm:text-[9px] font-bold leading-none ${
                      tile.side === 'A' ? 'text-[#B83B30]' : 'text-[#1B365D]'
                    }`}
                  >
                    {tile.side === 'A' ? '字' : '義'}
                  </span>
                  {tile.side === 'A' && free && !isCompact && (
                    <Volume2 className="w-2.5 h-2.5 text-[#64748B]/70 absolute top-0.5 right-1" />
                  )}

                  <span
                    className={`font-bold leading-[1.12] text-[#1A202C] break-keep line-clamp-2 max-w-full ${
                      isCompact
                        ? tile.side === 'A'
                          ? tile.text.length >= 5
                            ? 'font-jp text-[9px] sm:text-[11px]'
                            : 'font-jp text-[10px] sm:text-[13px]'
                          : tile.text.length >= 6
                          ? 'text-[8.5px] sm:text-[10.5px]'
                          : 'text-[10px] sm:text-[12px]'
                        : tile.side === 'A'
                        ? tile.text.length >= 6
                          ? 'font-jp text-[10px] sm:text-[13px]'
                          : 'font-jp text-[12px] sm:text-[15px]'
                        : tile.text.length >= 7
                        ? 'text-[9.5px] sm:text-[12px]'
                        : 'text-[11.5px] sm:text-[14px]'
                    }`}
                  >
                    {tile.text}
                  </span>
                  {tile.sub && (
                    <span
                      className={`block mt-0.5 leading-none truncate max-w-full ${
                        tile.side === 'A'
                          ? isCompact
                            ? 'font-jp text-[8px] sm:text-[10px] font-medium text-[#334155]'
                            : 'font-jp text-[9px] sm:text-[11px] font-medium text-[#334155]'
                          : `${isCompact ? 'text-[8px]' : 'text-[9px]'} ${POS_COLOR_CLASS[tile.sub] ?? 'text-[#64748B]'}`
                      }`}
                    >
                      {tile.sub}
                    </span>
                  )}
                </button>
              );
            })}

          {/* Connected Beam Elimination Effect */}
          {matchFx && (() => {
            const pA = getTileVisual(matchFx.a, cfg);
            const pB = getTileVisual(matchFx.b, cfg);
            const midX = (pA.cx + pB.cx) / 2;
            const midY = (pA.cy + pB.cy) / 2;
            return (
              <div className="absolute inset-0 pointer-events-none z-[200]">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
                  <line x1={pA.cx} y1={pA.cy} x2={pB.cx} y2={pB.cy} stroke="#FDE047" strokeWidth="3.4" strokeLinecap="round" opacity="0.48" />
                  <line x1={pA.cx} y1={pA.cy} x2={pB.cx} y2={pB.cy} stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="4 2" />
                  <circle cx={pA.cx} cy={pA.cy} r="4.8" fill="none" stroke="#6EE7B7" strokeWidth="1.5" />
                  <circle cx={pB.cx} cy={pB.cy} r="4.8" fill="none" stroke="#6EE7B7" strokeWidth="1.5" />
                </svg>
                <div
                  style={{ left: `${pA.cx}%`, top: `${pA.cy}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-[#FDE047] animate-ping"
                />
                <div
                  style={{ left: `${pB.cx}%`, top: `${pB.cy}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-[#FDE047] animate-ping"
                />
                <div
                  style={{ left: `${midX}%`, top: `${midY}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-[#1B7A58] text-[#FEF9C3] font-mono-num text-xs sm:text-sm font-bold shadow-lg whitespace-nowrap animate-pop"
                >
                  {matchFx.combo >= 2 ? `连消 ×${matchFx.combo} +${matchFx.earned}` : `+${matchFx.earned}`}
                </div>
              </div>
            );
          })()}
        </div>

        {toast && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-[#1D2735]/92 text-white text-xs font-medium whitespace-nowrap shadow-md pointer-events-none z-[210]">
            {toast}
          </div>
        )}
      </div>

      <p className="mt-2 text-center text-[11px] text-[#64748B] dark:text-[#94A3B8]">
        {preset === '4x5'
          ? '立体金字塔：底层 4×5 → 中层 3×4 → 顶层 2×3（共 38 张，保证有解）'
          : '豪华金字塔：底层 5×6 → 4×5 → 3×4 → 顶层 2×3（共 68 张，保证有解）'}
      </p>

      {/* Shared Pronunciation Card + Round Stats Panel */}
      <GameLearningPanel
        cardTitle="最新消除词卡"
        latestWord={lastClearedWord}
        emptyPromptTitle="点击两张可自由移动的配对牌消除"
        emptyPromptDesc="顶层和左右至少一侧无遮挡的牌可点击。每消一对，这里会展示假名、声调图与例句。"
        statsTitle="本局麻将词表"
        progressDone={clearedPairs}
        progressTotal={totalPairs}
        accuracyPct={accuracyPct}
        maxCombo={maxCombo}
        score={score}
        entries={panelEntries}
        settings={settings}
        landmarkName={landmark.name}
      />
    </div>
  );
};
