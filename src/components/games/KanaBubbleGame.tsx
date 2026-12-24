import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Eye, Flame, Heart, RotateCcw, RotateCw, Volume2 } from 'lucide-react';
import type { RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { HIRAGANA_POOL, KANA_CONFUSABLES, KATAKANA_POOL, POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { isKatakanaWord } from '../../services/romaji';
import { computeRating } from '../../services/srs';
import { JAPAN_LANDMARKS, JapanLandmarkBackdrop, pickRandomLandmark } from './JapanLandmarkBackdrop';
import type { JapanLandmark } from './JapanLandmarkBackdrop';
import { GameLearningPanel } from './GameLearningPanel';
import type { GameWordEntry } from './GameLearningPanel';

const COLS = 5;
const ROWS = 5; // 25 big circular bubbles — fits phone thumbs effortlessly!
const MAX_WORDS = 10;

interface BubbleCell {
  idx: number;
  r: number;
  c: number;
  char: string;
  key: string;
}

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function pickFreshQueue(words: VocabWord[], prevFirstId?: string): VocabWord[] {
  const limit = Math.min(MAX_WORDS, words.length);
  let next = shuffle(words).slice(0, limit);
  if (prevFirstId && next[0]?.id === prevFirstId && words.length > 1) {
    next = [...next.slice(1), next[0]];
  }
  return next;
}

function getNextLandmark(prev?: JapanLandmark): JapanLandmark {
  if (!prev || JAPAN_LANDMARKS.length <= 1) return pickRandomLandmark();
  const pool = JAPAN_LANDMARKS.filter((l) => l.id !== prev.id);
  return pool[Math.floor(Math.random() * pool.length)];
}

function isAdjacent(a: number, b: number): boolean {
  const ar = Math.floor(a / COLS);
  const ac = a % COLS;
  const br = Math.floor(b / COLS);
  const bc = b % COLS;
  return Math.abs(ar - br) <= 1 && Math.abs(ac - bc) <= 1 && a !== b;
}

// Guarantees a valid connected 8-direction path inside the 5x5 bubble grid for any kana length
function generateBoardForWord(word: VocabWord): { cells: BubbleCell[]; path: number[] } {
  const chars = Array.from(word.kana);
  const need = chars.length;

  let path: number[] = [];
  for (let attempt = 0; attempt < 80; attempt++) {
    const start = Math.floor(Math.random() * (ROWS * COLS));
    const cur = [start];
    const used = new Set<number>([start]);
    let stuck = false;
    while (cur.length < need) {
      const last = cur[cur.length - 1];
      const lr = Math.floor(last / COLS);
      const lc = last % COLS;
      const neighbors: number[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = lr + dr;
          const nc = lc + dc;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
            const ni = nr * COLS + nc;
            if (!used.has(ni)) neighbors.push(ni);
          }
        }
      }
      if (neighbors.length === 0) {
        stuck = true;
        break;
      }
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];
      cur.push(next);
      used.add(next);
    }
    if (!stuck && cur.length === need) {
      path = cur;
      break;
    }
  }

  // Fallback snake path if word is extraordinarily long
  if (path.length !== need) {
    path = [];
    for (let i = 0; i < Math.min(need, ROWS * COLS); i++) {
      const r = Math.floor(i / COLS);
      const c = r % 2 === 0 ? i % COLS : COLS - 1 - (i % COLS);
      path.push(r * COLS + c);
    }
  }

  const katakana = isKatakanaWord(word.kana);
  const pool = katakana ? KATAKANA_POOL : HIRAGANA_POOL;
  const confusables: string[] = [];
  for (const ch of chars) {
    for (const alt of KANA_CONFUSABLES[ch] ?? []) {
      if (!confusables.includes(alt)) confusables.push(alt);
    }
  }

  const charGrid: string[] = Array(ROWS * COLS).fill('');
  path.forEach((cellIdx, i) => {
    charGrid[cellIdx] = chars[i] ?? pool[0];
  });

  const nonce = Math.random().toString(36).slice(2, 6);
  const cells: BubbleCell[] = charGrid.map((existing, idx) => {
    let ch = existing;
    if (!ch) {
      if (confusables.length > 0 && Math.random() < 0.45) {
        ch = confusables[Math.floor(Math.random() * confusables.length)];
      } else {
        ch = pool[Math.floor(Math.random() * pool.length)];
      }
    }
    return {
      idx,
      r: Math.floor(idx / COLS),
      c: idx % COLS,
      char: ch,
      key: `${nonce}-${idx}`,
    };
  });

  return { cells, path };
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
    mode: 'spelling'
  ) => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const KanaBubbleGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const [queue, setQueue] = useState<VocabWord[]>(() => pickFreshQueue(words));
  const [wordIdx, setWordIdx] = useState(0);
  const [board, setBoard] = useState<{ cells: BubbleCell[]; path: number[] }>(() =>
    generateBoardForWord(queue[0])
  );
  const [selected, setSelected] = useState<number[]>([]);
  const [hearts, setHearts] = useState(4);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [resultsState, setResultsState] = useState<RoundWordResult[]>([]);
  const [hintActive, setHintActive] = useState(false);
  const [bursting, setBursting] = useState(false);
  const [wrongShake, setWrongShake] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lastClearedWord, setLastClearedWord] = useState<VocabWord | null>(null);
  const [landmark, setLandmark] = useState<JapanLandmark>(() => pickRandomLandmark());

  const draggingRef = useRef(false);
  const selectedRef = useRef<number[]>([]);
  const wordStartRef = useRef(Date.now());
  const sessionStartRef = useRef(Date.now());
  const wordMissedRef = useRef(false);
  const usedHintRef = useRef(false);
  const resultsRef = useRef<RoundWordResult[]>([]);
  const maxComboRef = useRef(0);
  const comboRef = useRef(0);
  const scoreRef = useRef(0);
  const heartsRef = useRef(4);
  const finishedRef = useRef(false);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const currentWord = queue[wordIdx];
  const targetChars = useMemo(
    () => (currentWord ? Array.from(currentWord.kana) : []),
    [currentWord]
  );

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 950);
  }, []);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    playSfx('victory', settings.soundFxEnabled);
    const finalResults = resultsRef.current;
    const correctCount = finalResults.filter((r) => r.isCorrect).length;
    const ratio = correctCount / Math.max(1, queue.length);
    onComplete({
      mode: 'spelling',
      lesson,
      title: `${title} · 假名气泡连线`,
      score: scoreRef.current,
      maxCombo: maxComboRef.current,
      durationSec: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
      correctCount,
      totalCount: queue.length,
      stars: ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.35 ? 1 : 0,
      results: finalResults,
    });
  }, [lesson, onComplete, queue.length, settings.soundFxEnabled, title]);

  const resolveChain = useCallback(
    (chain: number[]) => {
      if (bursting || finishedRef.current || !currentWord) return;
      const formed = chain.map((i) => board.cells[i]?.char ?? '').join('');
      if (formed === currentWord.kana) {
        setBursting(true);
        const responseMs = Date.now() - wordStartRef.current;
        const isClean = !wordMissedRef.current;
        const usedHint = usedHintRef.current;
        const rating = computeRating(isClean, responseMs, usedHint, 'spelling');
        const { nextDueAt, nextStage } = onRecordWord(currentWord, isClean, responseMs, usedHint, 'spelling');
        resultsRef.current = [
          ...resultsRef.current,
          { word: currentWord, rating, isCorrect: isClean, responseMs, usedHint, nextDueAt, nextStage },
        ];
        setResultsState(resultsRef.current);

        comboRef.current += 1;
        if (comboRef.current > maxComboRef.current) maxComboRef.current = comboRef.current;
        const gained = 100 + comboRef.current * 15;
        scoreRef.current += gained;
        setCombo(comboRef.current);
        setMaxCombo(maxComboRef.current);
        setScore(scoreRef.current);
        setLastClearedWord(currentWord);
        playSfx('correct', settings.soundFxEnabled, comboRef.current);
        speakJapanese(currentWord.kana, {
          rate: settings.speechRate,
          voiceName: settings.voiceName,
        });
        showToast(`${currentWord.word}（${currentWord.kana}）+${gained}`);

        window.setTimeout(() => {
          setBursting(false);
          setSelected([]);
          setHintActive(false);
          usedHintRef.current = false;
          wordMissedRef.current = false;
          wordStartRef.current = Date.now();
          if (wordIdx + 1 >= queue.length) {
            finishGame();
          } else {
            const nextIdx = wordIdx + 1;
            setWordIdx(nextIdx);
            setBoard(generateBoardForWord(queue[nextIdx]));
          }
        }, 420);
      } else if (chain.length >= targetChars.length) {
        // Full-length wrong chain
        playSfx('wrong', settings.soundFxEnabled);
        setWrongShake(true);
        comboRef.current = 0;
        wordMissedRef.current = true;
        setCombo(0);
        showToast(`「${formed}」不对哦，再试一次`);
        heartsRef.current = Math.max(0, heartsRef.current - 1);
        setHearts(heartsRef.current);
        window.setTimeout(() => {
          setWrongShake(false);
          setSelected([]);
          if (heartsRef.current === 0) finishGame();
        }, 320);
      }
    },
    [board.cells, bursting, currentWord, finishGame, onRecordWord, queue, settings.soundFxEnabled, settings.speechRate, settings.voiceName, showToast, targetChars.length, wordIdx]
  );

  const extendPath = useCallback(
    (cellIdx: number) => {
      if (bursting || finishedRef.current) return;
      const cur = selectedRef.current;
      // Undo one step when dragging back onto the second-to-last bubble
      if (cur.length >= 2 && cur[cur.length - 2] === cellIdx) {
        const next = cur.slice(0, -1);
        selectedRef.current = next;
        setSelected(next);
        playSfx('tick', settings.soundFxEnabled);
        return;
      }
      if (cur.includes(cellIdx)) return;
      if (cur.length === 0 || isAdjacent(cur[cur.length - 1], cellIdx)) {
        const next = [...cur, cellIdx];
        selectedRef.current = next;
        setSelected(next);
        playSfx('click', settings.soundFxEnabled, next.length);
        // Auto-pop immediately when the exact target sequence is completed!
        const formed = next.map((i) => board.cells[i]?.char ?? '').join('');
        if (currentWord && formed === currentWord.kana) {
          draggingRef.current = false;
          resolveChain(next);
        }
      }
    },
    [board.cells, bursting, currentWord, resolveChain, settings.soundFxEnabled]
  );

  const hitTestCell = (clientX: number, clientY: number): number | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const bubbleEl = el?.closest?.('[data-bubble-idx]') as HTMLElement | null;
    if (!bubbleEl) return null;
    const raw = bubbleEl.getAttribute('data-bubble-idx');
    const idx = raw ? Number(raw) : NaN;
    return Number.isFinite(idx) ? idx : null;
  };

  const handlePointerDown = (e: React.PointerEvent, cellIdx: number) => {
    if (bursting || finishedRef.current) return;
    e.preventDefault();
    draggingRef.current = true;
    const cur = selectedRef.current;
    // If clicking an already-tapped non-adjacent bubble, restart from it cleanly
    if (cur.length > 0 && !isAdjacent(cur[cur.length - 1], cellIdx) && !cur.includes(cellIdx)) {
      selectedRef.current = [cellIdx];
      setSelected([cellIdx]);
      playSfx('click', settings.soundFxEnabled, 1);
      return;
    }
    extendPath(cellIdx);
  };

  const handleGridPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current || bursting) return;
    const idx = hitTestCell(e.clientX, e.clientY);
    if (idx !== null) extendPath(idx);
  };

  const handleGridPointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const cur = selectedRef.current;
    if (cur.length >= targetChars.length) {
      resolveChain(cur);
    } else if (cur.length >= 2) {
      // Short incomplete swipe -> keep if user wants to tap-continue, or check hint
      const formed = cur.map((i) => board.cells[i]?.char ?? '').join('');
      if (currentWord && !currentWord.kana.startsWith(formed)) {
        setWrongShake(true);
        window.setTimeout(() => {
          setWrongShake(false);
          setSelected([]);
        }, 260);
      }
    }
  };

  const handleShuffle = () => {
    if (!currentWord || bursting) return;
    setSelected([]);
    setBoard(generateBoardForWord(currentWord));
    playSfx('tick', settings.soundFxEnabled);
  };

  const handleRestart = () => {
    const fresh = pickFreshQueue(words, queue[0]?.id);
    setQueue(fresh);
    setWordIdx(0);
    setBoard(generateBoardForWord(fresh[0]));
    setLandmark((prev) => getNextLandmark(prev));
    setSelected([]);
    selectedRef.current = [];
    setHearts(4);
    heartsRef.current = 4;
    setScore(0);
    scoreRef.current = 0;
    setCombo(0);
    comboRef.current = 0;
    setMaxCombo(0);
    maxComboRef.current = 0;
    resultsRef.current = [];
    setResultsState([]);
    setLastClearedWord(null);
    setHintActive(false);
    setBursting(false);
    setWrongShake(false);
    usedHintRef.current = false;
    wordMissedRef.current = false;
    finishedRef.current = false;
    wordStartRef.current = Date.now();
    sessionStartRef.current = Date.now();
    playSfx('click', settings.soundFxEnabled);
  };

  const handleHint = () => {
    setHintActive(true);
    usedHintRef.current = true;
  };

  // Next hint bubble index along the guaranteed path
  const nextHintCellIdx = useMemo(() => {
    if (!hintActive) return -1;
    const matchedLen = selected.length;
    if (matchedLen < board.path.length) return board.path[matchedLen];
    return board.path[0] ?? -1;
  }, [board.path, hintActive, selected.length]);

  if (!currentWord) return null;

  return (
    <div className="w-full max-w-lg mx-auto animate-pop select-none">
      {/* HUD */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[#475569] dark:text-[#B5C1D2] cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-mono-num whitespace-nowrap shrink-0">
          <span className="text-[#475569] dark:text-[#B5C1D2]">{wordIdx + 1}/{queue.length}</span>
          <span className="inline-flex items-center gap-0.5 text-[#B83B30] dark:text-[#EC7A70]">
            <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
            {hearts}
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-0.5 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {combo}
            </span>
          )}
          <span className="font-bold text-[#1D2735] dark:text-[#F0F4FA]">{score}</span>
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-xs font-medium cursor-pointer active:scale-95"
            aria-label="随机重开"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>重开</span>
          </button>
        </div>
      </div>

      {/* Target Word Card */}
      <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] px-3.5 py-2.5 mb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              一笔连出假名 · <span className={POS_COLOR_CLASS[currentWord.pos] ?? ''}>{currentWord.pos}</span>
            </div>
            <div className="text-lg sm:text-xl font-bold text-[#1D2735] dark:text-[#F0F4FA] flex items-baseline gap-2 truncate">
              <span className="truncate">{currentWord.meaning}</span>
              {hintActive && currentWord.word !== currentWord.kana && (
                <span className="font-jp text-xs font-medium text-[#24477A] dark:text-[#8BB4EE] shrink-0">{currentWord.word}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleShuffle}
              className="p-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] cursor-pointer active:scale-95"
              aria-label="重排气泡"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleHint}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-xs cursor-pointer active:scale-95"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>提示</span>
            </button>
            <button
              type="button"
              onClick={() =>
                speakJapanese(currentWord.kana, {
                  rate: settings.speechRate,
                  voiceName: settings.voiceName,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#EFF3F8] dark:bg-[#22324A] text-[#24477A] dark:text-[#8BB4EE] text-xs font-medium cursor-pointer active:scale-95"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>听音</span>
            </button>
          </div>
        </div>

        {/* Kana Progress Slots */}
        <div className="mt-2 flex items-center justify-center gap-1.5 flex-wrap">
          {targetChars.map((ch, i) => {
            const picked = selected[i] !== undefined ? board.cells[selected[i]]?.char : null;
            const revealHint = hintActive && !picked && i === selected.length;
            return (
              <span
                key={i}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full font-jp text-sm sm:text-base font-bold flex items-center justify-center border-2 transition-all ${
                  bursting
                    ? 'bg-[#1B7A58] border-[#1B7A58] text-white scale-105'
                    : picked
                    ? 'bg-[#EFF3F8] dark:bg-[#22324A] border-[#24477A] dark:border-[#6D9BE0] text-[#24477A] dark:text-[#8BB4EE]'
                    : revealHint
                    ? 'bg-[#FEF6E7] dark:bg-[#302514] border-[#D97706] dark:border-[#F5B05A] text-[#B45309] dark:text-[#F5B05A]'
                    : 'bg-[#F5F7FA] dark:bg-[#111824] border-[#DCE2EA] dark:border-[#263245] text-[#94A3B8]'
                }`}
              >
                {picked ?? (revealHint ? ch : '·')}
              </span>
            );
          })}
        </div>
      </div>

      {/* 5x5 Circular Kana Bubble Board with Live SVG Path Connector */}
      <div
        ref={gridRef}
        onPointerMove={handleGridPointerMove}
        onPointerUp={handleGridPointerUp}
        onPointerCancel={handleGridPointerUp}
        onPointerLeave={handleGridPointerUp}
        className={`relative overflow-hidden w-full aspect-square max-w-[440px] mx-auto rounded-2xl border-2 touch-none transition-colors ${
          wrongShake
            ? 'border-[#B83B30] animate-shake'
            : bursting
            ? 'border-[#1B7A58] dark:border-[#4FC497]'
            : 'border-[#CBD5E1] dark:border-[#2C3B52]'
        }`}
      >
        <JapanLandmarkBackdrop className="absolute inset-0 z-0" landmark={landmark} showCaption={false} />
        {/* SVG Elastic Connector Line */}
        {selected.length >= 2 && (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-2.5 sm:inset-3.5 w-[calc(100%-1.25rem)] h-[calc(100%-1.25rem)] sm:w-[calc(100%-1.75rem)] sm:h-[calc(100%-1.75rem)] pointer-events-none z-[5]"
          >
            <polyline
              fill="none"
              stroke={bursting ? '#1B7A58' : wrongShake ? '#B83B30' : '#24477A'}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.65"
              points={selected
                .map((idx) => {
                  const r = Math.floor(idx / COLS);
                  const c = idx % COLS;
                  return `${(c + 0.5) * (100 / COLS)},${(r + 0.5) * (100 / ROWS)}`;
                })
                .join(' ')}
            />
          </svg>
        )}

        {/* Circular Bubbles — pinned via absolute inset so iOS Safari never clips row 5 */}
        <div className="absolute inset-2.5 sm:inset-3.5 z-10 grid grid-cols-5 grid-rows-5 gap-1.5 sm:gap-2.5">
          {board.cells.map((cell) => {
            const order = selected.indexOf(cell.idx);
            const isPicked = order >= 0;
            const isHintNext = cell.idx === nextHintCellIdx && !isPicked;

            return (
              <button
                key={cell.key}
                type="button"
                data-bubble-idx={cell.idx}
                onPointerDown={(e) => handlePointerDown(e, cell.idx)}
                className={`relative w-full h-full min-w-0 min-h-0 rounded-full font-jp text-base sm:text-2xl font-bold flex items-center justify-center transition-all duration-150 cursor-pointer border-2 shadow-sm ${
                  isPicked
                    ? bursting
                      ? 'bg-[#1B7A58] border-[#6EE7B7] text-white scale-105 shadow-md'
                      : wrongShake
                      ? 'bg-[#B83B30] border-[#FCA5A5] text-white scale-95'
                      : 'bg-[#24477A] dark:bg-[#6D9BE0] border-[#93C5FD] text-white dark:text-[#0E131B] scale-105 shadow-md'
                    : isHintNext
                    ? 'bg-[#FEF6E7] dark:bg-[#302514] border-[#D97706] dark:border-[#F5B05A] text-[#B45309] dark:text-[#F5B05A] animate-pulse'
                    : 'bg-white/95 dark:bg-[#1E2C42]/95 border-[#CFD8E3] dark:border-[#384D6E] text-[#1D2735] dark:text-[#F0F4FA] hover:border-[#24477A] dark:hover:border-[#6D9BE0]'
                }`}
              >
                <span className="leading-none">{cell.char}</span>
                {isPicked && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-white dark:bg-[#0E131B] text-[#24477A] dark:text-[#8BB4EE] font-mono-num text-[10px] font-bold flex items-center justify-center border border-current">
                    {order + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {toast && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-lg bg-[#1D2735]/92 text-white text-xs font-medium whitespace-nowrap shadow-md pointer-events-none z-20">
            {toast}
          </div>
        )}
      </div>

      {/* Helper & Landmark Bar */}
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-[#64748B] dark:text-[#94A3B8]">
        <span className="truncate">一笔滑过相邻气泡（含斜角），回滑撤回</span>
        <div className="flex items-center gap-2 shrink-0">
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => setSelected([])}
              className="text-[#24477A] dark:text-[#8BB4EE] font-medium cursor-pointer"
            >
              清空
            </button>
          )}
          <span className="opacity-75">{landmark.name}</span>
        </div>
      </div>

      {/* Unified Pronunciation Card + Round Stats Panel */}
      <GameLearningPanel
        cardTitle="上一词已解锁"
        latestWord={lastClearedWord}
        emptyPromptTitle={`本词提示：共 ${targetChars.length} 个假名（${currentWord.pos}）`}
        emptyPromptDesc="可以先点「听音」听发音，再按顺序一笔划连气泡。每解开一词，这里会展示假名、声调图与例句。"
        statsTitle="本局气泡词表"
        progressDone={resultsState.length}
        progressTotal={queue.length}
        accuracyPct={
          resultsState.length > 0
            ? Math.round((resultsState.filter((r) => r.isCorrect).length / resultsState.length) * 100)
            : undefined
        }
        maxCombo={maxCombo}
        score={score}
        entries={queue.map((w, idx): GameWordEntry => {
          const found = resultsState.find((r) => r.word.id === w.id);
          return {
            word: w,
            status: found ? (found.isCorrect ? 'cleared' : 'missed') : 'pending',
            meta: `词 ${idx + 1}`,
          };
        })}
        settings={settings}
        landmarkName={landmark.name}
      />
    </div>
  );
};
