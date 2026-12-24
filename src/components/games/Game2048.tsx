import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Flag, RotateCcw, Undo2, Volume2 } from 'lucide-react';
import type { RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { playSfx, speakJapanese } from '../../services/audio';
import { computeRating } from '../../services/srs';
import { PitchAccentChart } from '../JapaneseUI';
import { JAPAN_LANDMARKS, JapanLandmarkBackdrop, pickRandomLandmark } from './JapanLandmarkBackdrop';
import type { JapanLandmark } from './JapanLandmarkBackdrop';

type Grid = number[][]; // 0 = empty, 1..11 = tier index (2^tier)
type SlideDir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

interface NextSpawn {
  r: number;
  c: number;
  val: number;
}

const SIZE = 4;
const MOVE_LIMIT = 40;
const AUTO_SPEAK_KEY = 'kotoba_2048_speak_counts';

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function pickFreshLadder(words: VocabWord[], prevFirstId?: string): VocabWord[] {
  if (words.length <= 1) return [...words];
  let picked = shuffle(words).slice(0, Math.min(11, words.length));
  if (prevFirstId && picked[0]?.id === prevFirstId && words.length > 1) {
    picked = [...picked.slice(1), picked[0]];
  }
  return picked;
}

function getNextLandmark(prev?: JapanLandmark): JapanLandmark {
  if (!prev || JAPAN_LANDMARKS.length <= 1) return pickRandomLandmark();
  const pool = JAPAN_LANDMARKS.filter((l) => l.id !== prev.id);
  return pool[Math.floor(Math.random() * pool.length)];
}

function readSpeakCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(AUTO_SPEAK_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function incrementSpeakCount(wordId: string): void {
  try {
    const counts = readSpeakCounts();
    counts[wordId] = (counts[wordId] ?? 0) + 1;
    localStorage.setItem(AUTO_SPEAK_KEY, JSON.stringify(counts));
  } catch {
    // ignore storage errors
  }
}

const TIER_COLORS: Record<number, string> = {
  1: 'bg-[#F0F4F8] dark:bg-[#1E293B] text-[#1D2735] dark:text-[#E8EEF6]',
  2: 'bg-[#E1EBF5] dark:bg-[#23344A] text-[#1B365D] dark:text-[#C5DBF5]',
  3: 'bg-[#D7EBE3] dark:bg-[#1D3E35] text-[#145940] dark:text-[#A4E6CC]',
  4: 'bg-[#FCEAD2] dark:bg-[#4A3219] text-[#8C4D06] dark:text-[#F8CC90]',
  5: 'bg-[#F9D8D4] dark:bg-[#4F2522] text-[#8E2B22] dark:text-[#F6B0A9]',
  6: 'bg-[#24477A] dark:bg-[#3A6BB0] text-white',
  7: 'bg-[#1B7A58] dark:bg-[#2E8C69] text-white',
  8: 'bg-[#B45309] dark:bg-[#C76A1A] text-white',
  9: 'bg-[#B83B30] dark:bg-[#C94B40] text-white',
  10: 'bg-[#4C1D95] dark:bg-[#6D28D9] text-white',
  11: 'bg-[#111827] dark:bg-[#F5B05A] text-white dark:text-[#0E131B]',
};

function emptyGrid(): Grid {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneGrid(g: Grid): Grid {
  return g.map((r) => [...r]);
}

function getEmptyCells(grid: Grid): [number, number][] {
  const empties: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === 0) empties.push([r, c]);
    }
  }
  return empties;
}

function pickNextSpawn(grid: Grid): NextSpawn | null {
  const empties = getEmptyCells(grid);
  if (empties.length === 0) return null;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  return { r, c, val: Math.random() < 0.85 ? 1 : 2 };
}

function addRandomTile(grid: Grid, preferred?: NextSpawn | null): Grid {
  const g = cloneGrid(grid);
  if (preferred && g[preferred.r][preferred.c] === 0) {
    g[preferred.r][preferred.c] = preferred.val;
    return g;
  }
  const empties = getEmptyCells(g);
  if (empties.length === 0) return g;
  const [rr, cc] = empties[Math.floor(Math.random() * empties.length)];
  g[rr][cc] = Math.random() < 0.85 ? 1 : 2;
  return g;
}

function initGameState(): { grid: Grid; nextSpawn: NextSpawn | null } {
  const g = addRandomTile(addRandomTile(emptyGrid()));
  return { grid: g, nextSpawn: pickNextSpawn(g) };
}

function slideLine(line: number[]): { next: number[]; gained: number; mergedTiers: number[]; moved: boolean } {
  const nonZero = line.filter((v) => v > 0);
  const out: number[] = [];
  const mergedTiers: number[] = [];
  let gained = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const upgraded = Math.min(11, nonZero[i] + 1);
      out.push(upgraded);
      mergedTiers.push(upgraded);
      gained += Math.pow(2, upgraded);
      i += 2;
    } else {
      out.push(nonZero[i]);
      i += 1;
    }
  }
  while (out.length < SIZE) out.push(0);
  const moved = out.some((v, idx) => v !== line[idx]);
  return { next: out, gained, mergedTiers, moved };
}

function moveGrid(grid: Grid, dir: SlideDir): { next: Grid; gained: number; mergedTiers: number[]; moved: boolean } {
  const g = cloneGrid(grid);
  let totalGained = 0;
  let movedAny = false;
  const allMerged: number[] = [];

  if (dir === 'LEFT' || dir === 'RIGHT') {
    for (let r = 0; r < SIZE; r++) {
      const line = dir === 'LEFT' ? g[r] : [...g[r]].reverse();
      const res = slideLine(line);
      const finalRow = dir === 'LEFT' ? res.next : [...res.next].reverse();
      g[r] = finalRow;
      totalGained += res.gained;
      allMerged.push(...res.mergedTiers);
      if (res.moved) movedAny = true;
    }
  } else {
    for (let c = 0; c < SIZE; c++) {
      const col = Array.from({ length: SIZE }, (_, r) => g[r][c]);
      const line = dir === 'UP' ? col : [...col].reverse();
      const res = slideLine(line);
      const finalCol = dir === 'UP' ? res.next : [...res.next].reverse();
      for (let r = 0; r < SIZE; r++) g[r][c] = finalCol[r];
      totalGained += res.gained;
      allMerged.push(...res.mergedTiers);
      if (res.moved) movedAny = true;
    }
  }
  return { next: g, gained: totalGained, mergedTiers: allMerged, moved: movedAny };
}

function hasAnyMove(grid: Grid): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === 0) return true;
      if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
      if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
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
    mode: 'boss'
  ) => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const Game2048: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const [ladder, setLadder] = useState<VocabWord[]>(() => pickFreshLadder(words));
  const [landmark, setLandmark] = useState<JapanLandmark>(() => pickRandomLandmark());

  // Re-seed if lesson word pool changes
  const wordsKey = useMemo(() => words.map((w) => w.id).join(','), [words]);
  const prevWordsKeyRef = useRef(wordsKey);
  useEffect(() => {
    if (prevWordsKeyRef.current !== wordsKey) {
      prevWordsKeyRef.current = wordsKey;
      const fresh = pickFreshLadder(words);
      setLadder(fresh);
      setLastMergedWord(fresh[0] ?? null);
    }
  }, [words, wordsKey]);

  const wordForTier = useCallback(
    (tier: number): VocabWord | undefined => {
      if (ladder.length === 0) return undefined;
      return ladder[(tier - 1) % ladder.length];
    },
    [ladder]
  );

  const [board, setBoard] = useState<{ grid: Grid; nextSpawn: NextSpawn | null }>(() => initGameState());
  const [prevSnapshot, setPrevSnapshot] = useState<{
    grid: Grid;
    nextSpawn: NextSpawn | null;
    score: number;
    moves: number;
  } | null>(null);
  const [score, setScore] = useState(0);
  const [moves, setMoves] = useState(0);
  const [maxTier, setMaxTier] = useState(2);
  const [lastMergedWord, setLastMergedWord] = useState<VocabWord | null>(() => ladder[0] ?? null);
  const [unlockedTiers, setUnlockedTiers] = useState<Set<number>>(() => new Set([1, 2]));
  const [recordedIds, setRecordedIds] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<RoundWordResult[]>([]);
  const [gameOver, setGameOver] = useState(false);

  const { grid, nextSpawn } = board;

  const startRef = useRef(Date.now());
  const swipeZoneRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const ladderSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const doFinish = useCallback(() => {
    playSfx('victory', settings.soundFxEnabled);
    const stars = maxTier >= 7 ? 3 : maxTier >= 5 ? 2 : maxTier >= 3 ? 1 : 0;
    onComplete({
      mode: 'boss',
      lesson,
      title: `${title} · 词汇 2048`,
      score,
      maxCombo: maxTier,
      durationSec: Math.max(1, Math.round((Date.now() - startRef.current) / 1000)),
      correctCount: results.length,
      totalCount: Math.max(results.length, ladder.length),
      stars,
      results,
    });
  }, [ladder.length, lesson, maxTier, onComplete, results, score, settings.soundFxEnabled, title]);

  const doMove = useCallback(
    (dir: SlideDir) => {
      if (gameOver) return;
      const res = moveGrid(grid, dir);
      if (!res.moved) return;

      setPrevSnapshot({ grid, nextSpawn, score, moves });
      const after = addRandomTile(res.next, nextSpawn);
      setBoard({ grid: after, nextSpawn: pickNextSpawn(after) });
      setMoves((m) => m + 1);
      setScore((s) => s + res.gained);
      playSfx(
        res.mergedTiers.length > 0 ? 'match' : 'click',
        settings.soundFxEnabled,
        Math.min(6, res.mergedTiers.length + 1)
      );

      if (res.mergedTiers.length > 0) {
        const bestMerged = Math.max(...res.mergedTiers);
        setMaxTier((m) => Math.max(m, bestMerged));

        // Always pronounce on every merge; if multiple tiles merge in one move,
        // pick the word with the fewest cumulative reads (tie-break: highest tier).
        const counts = readSpeakCounts();
        const uniqueCandidates = Array.from(
          new Map(
            res.mergedTiers
              .map((tier) => ({ tier, word: wordForTier(tier) }))
              .filter((c): c is { tier: number; word: VocabWord } => !!c.word)
              .map((c) => [c.word.id, c])
          ).values()
        );
        uniqueCandidates.sort((a, b) => {
          const diff = (counts[a.word.id] ?? 0) - (counts[b.word.id] ?? 0);
          return diff !== 0 ? diff : b.tier - a.tier;
        });

        const chosen = uniqueCandidates[0];
        if (chosen) {
          setLastMergedWord(chosen.word);
          incrementSpeakCount(chosen.word.id);
          speakJapanese(chosen.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
        }

        // Record any newly reached merged words for Ebbinghaus SRS
        const newlyReached = uniqueCandidates
          .map((c) => c.word)
          .filter((w) => !recordedIds.has(w.id));
        if (newlyReached.length > 0) {
          const elapsed = Math.min(6000, Date.now() - startRef.current);
          const nextRecorded = new Set(recordedIds);
          const newEntries: RoundWordResult[] = [];
          for (const w of newlyReached) {
            nextRecorded.add(w.id);
            const rating = computeRating(true, elapsed, false, 'boss');
            const { nextDueAt, nextStage } = onRecordWord(w, true, elapsed, false, 'boss');
            newEntries.push({ word: w, rating, isCorrect: true, responseMs: elapsed, usedHint: false, nextDueAt, nextStage });
          }
          setRecordedIds(nextRecorded);
          setResults((prev) => [...prev, ...newEntries]);
        }

        setUnlockedTiers((prev) => {
          const next = new Set(prev);
          res.mergedTiers.forEach((t) => next.add(t));
          return next;
        });
      }

      if (!hasAnyMove(after)) {
        setGameOver(true);
      }
    },
    [
      gameOver,
      grid,
      moves,
      nextSpawn,
      onRecordWord,
      recordedIds,
      score,
      settings.soundFxEnabled,
      settings.speechRate,
      settings.voiceName,
      wordForTier,
    ]
  );

  // Full-area smart touch gesture handler (covers entire upper screen / red box).
  // Allows native scrolling ONLY when the user is clearly trying to scroll the page
  // (already scrolled down, dragging inside the evolution list, or slow top-edge pull).
  const doMoveRef = useRef(doMove);
  useEffect(() => {
    doMoveRef.current = doMove;
  }, [doMove]);

  useEffect(() => {
    const zone = swipeZoneRef.current;
    if (!zone) return;

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let startedOnBoard = false;
    let allowScroll = false;
    let active = false;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        active = false;
        allowScroll = true;
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input, select, [data-scroll-area="true"]')) {
        active = false;
        allowScroll = true;
        return;
      }
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      startTime = performance.now();
      startedOnBoard = !!boardRef.current?.contains(target);
      allowScroll = false;
      active = true;
    };

    const onMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (absX < 8 && absY < 8) return;

      if (startedOnBoard) {
        // Inside the board, all 4 directions ALWAYS control 2048
        e.preventDefault();
        return;
      }

      // Horizontal swipes anywhere in the zone always move tiles LEFT/RIGHT
      if (absX > absY * 1.15) {
        allowScroll = false;
        e.preventDefault();
        return;
      }

      // Vertical gesture outside the board: detect clear page-scroll intent
      const atTop = window.scrollY <= 8;
      const draggingDownFromTopEdge = atTop && dy > 0 && startY < 56;
      const scrolledDownVertical = !atTop && absY > absX;

      if (draggingDownFromTopEdge || scrolledDownVertical) {
        allowScroll = true;
        return;
      }

      // Otherwise treat vertical swipe in the game zone as UP/DOWN 2048 control
      e.preventDefault();
    };

    const onEnd = (e: TouchEvent) => {
      if (!active || allowScroll || e.changedTouches.length === 0) {
        active = false;
        return;
      }
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const elapsed = performance.now() - startTime;
      active = false;

      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      // Ignore very slow vertical drags outside the board so users aren't surprised
      if (!startedOnBoard && Math.abs(dy) > Math.abs(dx) && elapsed > 550) return;

      if (Math.abs(dx) > Math.abs(dy)) {
        doMoveRef.current(dx > 0 ? 'RIGHT' : 'LEFT');
      } else {
        doMoveRef.current(dy > 0 ? 'DOWN' : 'UP');
      }
    };

    zone.addEventListener('touchstart', onStart, { passive: true });
    zone.addEventListener('touchmove', onMove, { passive: false });
    zone.addEventListener('touchend', onEnd, { passive: true });
    zone.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      zone.removeEventListener('touchstart', onStart);
      zone.removeEventListener('touchmove', onMove);
      zone.removeEventListener('touchend', onEnd);
      zone.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  // Keyboard arrow / WASD
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (k === 'arrowup' || k === 'w') doMove('UP');
      else if (k === 'arrowdown' || k === 's') doMove('DOWN');
      else if (k === 'arrowleft' || k === 'a') doMove('LEFT');
      else if (k === 'arrowright' || k === 'd') doMove('RIGHT');
      else if (k === 'escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doMove, onExit]);

  // Restart with a FRESH random word ladder and FRESH Japan landmark
  const handleRestart = () => {
    const fresh = pickFreshLadder(words, ladder[0]?.id);
    setLadder(fresh);
    setLandmark((prev) => getNextLandmark(prev));
    setBoard(initGameState());
    setPrevSnapshot(null);
    setScore(0);
    setMoves(0);
    setMaxTier(2);
    setLastMergedWord(fresh[0] ?? null);
    setGameOver(false);
    setUnlockedTiers(new Set([1, 2]));
    setRecordedIds(new Set());
    setResults([]);
    startRef.current = Date.now();
    playSfx('click', settings.soundFxEnabled);
  };

  const handleUndo = () => {
    if (!prevSnapshot) return;
    setBoard({ grid: prevSnapshot.grid, nextSpawn: prevSnapshot.nextSpawn });
    setScore(prevSnapshot.score);
    setMoves(prevSnapshot.moves);
    setPrevSnapshot(null);
    setGameOver(false);
    playSfx('click', settings.soundFxEnabled);
  };

  const unlockPct = Math.min(100, Math.round((unlockedTiers.size / Math.max(1, ladder.length)) * 100));

  return (
    <div ref={swipeZoneRef} className="max-w-5xl mx-auto px-1.5 sm:px-4 py-1.5 sm:py-4 animate-pop">
      {/* Clean Non-Wrapping Mobile HUD */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#E9EEF4] dark:hover:bg-[#1E293B] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>退出</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!prevSnapshot}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-xs font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>撤回</span>
            </button>
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
              aria-label="随机重开"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重开</span>
            </button>
            <button
              type="button"
              onClick={doFinish}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg btn-primary-theme text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>结算</span>
            </button>
          </div>
        </div>

        {/* Single-line stats strip */}
        <div className="flex items-center justify-between sm:justify-end gap-3 px-3 py-1.5 rounded-lg bg-white/80 dark:bg-[#161E2B]/80 border border-[#E2E7EE] dark:border-[#263245] text-xs font-mono-num whitespace-nowrap">
          <span className="text-[#475569] dark:text-[#B5C1D2]">步数 {moves}</span>
          <span className="font-semibold text-[#1B7A58] dark:text-[#55CA9D]">最高 {Math.pow(2, maxTier)}</span>
          <span className="font-bold text-[#1D2735] dark:text-[#F0F4FA]">{score} 分</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 2048 Board */}
        <div className="lg:col-span-7">
          <div
            ref={boardRef}
            className="relative overflow-hidden max-w-[460px] mx-auto rounded-2xl p-2.5 sm:p-3 select-none touch-none border border-[#B4C0D0] dark:border-[#263245]"
          >
            <JapanLandmarkBackdrop className="absolute inset-0 z-0" landmark={landmark} showCaption={false} />
            <div className="absolute inset-0 z-[1] bg-white/25 dark:bg-[#0B121E]/38 pointer-events-none" />
            <div className="relative z-10 w-full aspect-square">
              <div className="absolute inset-0 grid grid-cols-4 grid-rows-4 gap-2 sm:gap-2.5">
                {grid.flatMap((row, r) =>
                  row.map((val, c) => {
                    const w = val > 0 ? wordForTier(val) : undefined;
                    const num = val > 0 ? Math.pow(2, val) : 0;
                    const isNextSpawn = val === 0 && nextSpawn?.r === r && nextSpawn?.c === c;
                    return (
                      <div
                        key={`${r}-${c}`}
                        onClick={() =>
                          w && speakJapanese(w.kana, { rate: settings.speechRate, voiceName: settings.voiceName })
                        }
                        className={`relative w-full h-full min-w-0 min-h-0 overflow-hidden rounded-xl flex flex-col items-center justify-center p-1 text-center transition-all duration-150 border-2 ${
                          val === 0
                            ? isNextSpawn
                              ? 'bg-white/55 dark:bg-[#1E2E46]/65 border-dashed border-[#24477A]/80 dark:border-[#7DA8E8]/85'
                              : 'bg-white/38 dark:bg-[#141E2E]/52 border-white/30 dark:border-white/10'
                            : `${TIER_COLORS[val] ?? TIER_COLORS[11]} border-transparent shadow-sm cursor-pointer animate-pop`
                        }`}
                      >
                        {isNextSpawn && nextSpawn && (
                          <span className="font-mono-num text-sm sm:text-base font-bold text-[#24477A]/60 dark:text-[#8BB4EE]/70 animate-pulse">
                            {Math.pow(2, nextSpawn.val)}
                          </span>
                        )}
                        {val > 0 && w && (
                          <>
                            <span className="absolute top-1 right-1.5 font-mono-num text-[9px] sm:text-[10px] opacity-65">
                              {num}
                            </span>
                            <span className="font-jp font-bold text-xs sm:text-base leading-tight break-keep line-clamp-2 max-w-full px-0.5">
                              {w.word}
                            </span>
                            <span className="text-[9px] sm:text-[11px] opacity-85 truncate max-w-full mt-0.5">
                              {w.meaning}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {gameOver && (
              <div className="absolute inset-0 z-20 rounded-2xl bg-black/55 flex flex-col items-center justify-center gap-3">
                <div className="text-white text-2xl font-bold">棋盘已满</div>
                <div className="text-white/85 text-sm font-mono-num">
                  得分 {score} · 最高合成 {Math.pow(2, maxTier)}
                </div>
                <div className="flex gap-2.5 mt-1">
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="px-4 py-2 rounded-lg bg-white text-[#1D2735] text-sm font-medium cursor-pointer"
                  >
                    随机重开
                  </button>
                  <button
                    type="button"
                    onClick={doFinish}
                    className="px-4 py-2 rounded-lg bg-[#6D9BE0] text-[#0E131B] text-sm font-semibold cursor-pointer"
                  >
                    结算入库
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 max-w-[460px] mx-auto text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            <span className="truncate">全区域可滑 · 虚线框为下步位置 · 多合成优先读少听词</span>
            <button
              type="button"
              onClick={() => ladderSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="lg:hidden inline-flex items-center gap-0.5 text-[#24477A] dark:text-[#8BB4EE] font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>词表</span>
              <ArrowDown className="w-3 h-3" />
            </button>
            <span className="hidden lg:inline whitespace-nowrap shrink-0">达 {MOVE_LIMIT} 步可结算</span>
          </div>
        </div>

        {/* Right / Bottom Panel: Latest Unlocked Word + Round Stats & Evolution Ladder */}
        <div className="lg:col-span-5 space-y-3">
          {lastMergedWord && (
            <div className="rounded-xl bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8] mb-2">
                <span>最新合成词卡 · 第 {lastMergedWord.lesson} 课</span>
                <button
                  type="button"
                  onClick={() =>
                    speakJapanese(lastMergedWord.kana, {
                      rate: settings.speechRate,
                      voiceName: settings.voiceName,
                    })
                  }
                  className="inline-flex items-center gap-1 text-[#24477A] dark:text-[#8BB4EE] font-medium cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>朗读</span>
                </button>
              </div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-jp text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">
                    {lastMergedWord.word}
                  </div>
                  <div className="font-jp text-sm text-[#24477A] dark:text-[#8BB4EE]">
                    {lastMergedWord.kana} · {lastMergedWord.meaning}
                  </div>
                  {settings.showRomaji && (
                    <div className="font-mono-num text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      {lastMergedWord.romaji} · {lastMergedWord.pos}
                    </div>
                  )}
                </div>
                <PitchAccentChart kana={lastMergedWord.kana} pitch={lastMergedWord.pitch} compact />
              </div>
              <p className="mt-2 font-jp text-xs text-[#475569] dark:text-[#B5C1D2]">
                {lastMergedWord.exampleJp}
              </p>
            </div>
          )}

          <div
            ref={ladderSectionRef}
            data-scroll-area="true"
            className="rounded-xl bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1D2735] dark:text-[#F0F4FA]">
                本局词汇进化链（{unlockedTiers.size} / {ladder.length}）
              </h3>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-[#64748B] dark:text-[#94A3B8]">{landmark.name}</span>
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="lg:hidden inline-flex items-center gap-0.5 text-[#24477A] dark:text-[#8BB4EE] font-medium cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                  <span>回棋盘</span>
                </button>
              </div>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[#E8ECF2] dark:bg-[#222E40] overflow-hidden">
              <div
                className="h-full bg-[#24477A] dark:bg-[#6D9BE0] transition-all duration-300"
                style={{ width: `${unlockPct}%` }}
              />
            </div>

            <div className="grid grid-cols-4 gap-2 text-center font-mono-num">
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-1.5 px-1">
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">解锁</div>
                <div className="text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA]">{unlockPct}%</div>
              </div>
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-1.5 px-1">
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">步数</div>
                <div className="text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA]">{moves}</div>
              </div>
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-1.5 px-1">
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">最高</div>
                <div className="text-sm font-bold text-[#1B7A58] dark:text-[#55CA9D]">{Math.pow(2, maxTier)}</div>
              </div>
              <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-1.5 px-1">
                <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">得分</div>
                <div className="text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA]">{score}</div>
              </div>
            </div>

            <div
              data-scroll-area="true"
              className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-0.5 touch-pan-y"
            >
              {ladder.map((w, idx) => {
                const tier = idx + 1;
                const unlocked = unlockedTiers.has(tier);
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() =>
                      speakJapanese(w.kana, { rate: settings.speechRate, voiceName: settings.voiceName })
                    }
                    className={`rounded-lg px-2.5 py-2 border text-left transition-colors cursor-pointer ${
                      unlocked
                        ? 'bg-[#F8FAFC] dark:bg-[#1B2535] border-[#DCE2EA] dark:border-[#2C3A4F]'
                        : 'opacity-45 bg-[#F2F4F7] dark:bg-[#121926] border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-num text-[#64748B] dark:text-[#94A3B8]">
                      <span>{Math.pow(2, tier)}</span>
                      <span>{unlocked ? '已合成' : '未解锁'}</span>
                    </div>
                    <div className="font-jp text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA] truncate mt-0.5">
                      {unlocked ? w.word : '？？？'}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                      {unlocked ? w.meaning : '继续合并解锁'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
