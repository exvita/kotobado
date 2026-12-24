import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Delete, Eye, Flame, Heart, Lightbulb, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import type { RoundSummary, RoundWordResult, SpellingInputMode, UserSettings, VocabWord } from '../../types';
import { ERROR_TAG_LABELS, HIRAGANA_POOL, KANA_CONFUSABLES, KATAKANA_POOL, POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { isKatakanaWord, normalizeKanaForCompare, romajiToHiragana } from '../../services/romaji';
import { computeRating, EBBINGHAUS_STAGES } from '../../services/srs';
import { PitchAccentChart } from '../JapaneseUI';

const TIMER_SECONDS = 18;
const MAX_HEARTS = 5;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildTilesForWord(kana: string): { id: string; char: string }[] {
  const targetChars = Array.from(kana);
  const katakana = isKatakanaWord(kana);
  const pool = katakana ? KATAKANA_POOL : HIRAGANA_POOL;
  const distractorSet: string[] = [];

  for (const ch of targetChars) {
    const conf = KANA_CONFUSABLES[ch];
    if (conf) {
      for (const c of conf) {
        if (!distractorSet.includes(c) && distractorSet.length < 4) {
          distractorSet.push(c);
        }
      }
    }
  }
  while (distractorSet.length < Math.min(5, Math.max(3, Math.ceil(targetChars.length * 0.6)))) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (!distractorSet.includes(pick)) distractorSet.push(pick);
  }

  return shuffle(
    [...targetChars, ...distractorSet].map((char, idx) => ({ id: `${idx}-${char}`, char }))
  );
}

interface Props {
  title: string;
  lesson?: number;
  words: VocabWord[];
  settings: UserSettings;
  onRecordWord: (word: VocabWord, isCorrect: boolean, responseMs: number, usedHint: boolean, mode: 'spelling') => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const SpellingGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const [queue, setQueue] = useState<VocabWord[]>(() => shuffle(words));
  const [index, setIndex] = useState(0);
  const [inputMode, setInputMode] = useState<SpellingInputMode>(settings.spellingInputMode);
  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([]);
  const [romajiRaw, setRomajiRaw] = useState('');
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIMER_SECONDS);
  const [showKanjiHint, setShowKanjiHint] = useState(false);
  const [showTrapHint, setShowTrapHint] = useState(false);
  const [hintsLeft, setHintsLeft] = useState(3);
  const [feedback, setFeedback] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [shakeKey, setShakeKey] = useState(0);
  const [floatingPts, setFloatingPts] = useState<string | null>(null);
  const [results, setResults] = useState<RoundWordResult[]>([]);
  const [retryIds, setRetryIds] = useState<Set<string>>(new Set());

  const questionStartRef = useRef(Date.now());
  const sessionStartRef = useRef(Date.now());
  const romajiInputRef = useRef<HTMLInputElement>(null);

  const currentWord = queue[index];
  const targetChars = useMemo(() => (currentWord ? Array.from(currentWord.kana) : []), [currentWord]);
  const tiles = useMemo(() => (currentWord ? buildTilesForWord(currentWord.kana) : []), [currentWord]);

  const tileTyped = useMemo(() => {
    const map = new Map(tiles.map((t) => [t.id, t.char]));
    return selectedTileIds.map((id) => map.get(id) ?? '').join('');
  }, [selectedTileIds, tiles]);

  const romajiConverted = useMemo(() => romajiToHiragana(romajiRaw), [romajiRaw]);

  const speakCurrent = useCallback(() => {
    if (!currentWord) return;
    speakJapanese(currentWord.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
  }, [currentWord, settings.speechRate, settings.voiceName]);

  useEffect(() => {
    if (!currentWord) return;
    setSelectedTileIds([]);
    setRomajiRaw('');
    setTimeLeft(TIMER_SECONDS);
    setShowKanjiHint(false);
    setShowTrapHint(false);
    setFeedback('idle');
    questionStartRef.current = Date.now();
    if (inputMode === 'romaji') {
      setTimeout(() => romajiInputRef.current?.focus(), 60);
    }
  }, [index, currentWord, inputMode]);

  const finishRound = useCallback(
    (finalResults: RoundWordResult[], finalScore: number, finalMaxCombo: number) => {
      playSfx('victory', settings.soundFxEnabled);
      const uniqueCount = Math.max(1, words.length);
      const correctCount = finalResults.filter((r) => r.isCorrect).length;
      const ratio = correctCount / Math.max(1, finalResults.length);
      const stars = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= 0.45 ? 1 : 0;
      onComplete({
        mode: 'spelling',
        lesson,
        title,
        score: finalScore,
        maxCombo: finalMaxCombo,
        durationSec: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
        correctCount,
        totalCount: Math.max(uniqueCount, finalResults.length),
        stars,
        results: finalResults,
      });
    },
    [lesson, onComplete, settings.soundFxEnabled, title, words.length]
  );

  const advance = useCallback(() => {
    if (index + 1 >= queue.length) {
      finishRound(results, score, maxCombo);
    } else {
      setIndex((i) => i + 1);
    }
  }, [finishRound, index, maxCombo, queue.length, results, score]);

  const handleOutcome = useCallback(
    (isCorrect: boolean) => {
      if (!currentWord || feedback !== 'idle') return;
      const responseMs = Date.now() - questionStartRef.current;
      const usedHint = showKanjiHint || showTrapHint;
      const rating = computeRating(isCorrect, responseMs, usedHint, 'spelling');
      const { nextDueAt, nextStage } = onRecordWord(currentWord, isCorrect, responseMs, usedHint, 'spelling');

      const nextCombo = isCorrect ? combo + 1 : 0;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const multiplier = nextCombo >= 8 ? 3 : nextCombo >= 5 ? 2 : nextCombo >= 3 ? 1.5 : 1;
      const earned = isCorrect ? Math.round((100 + timeLeft * 4) * multiplier) : 0;

      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setScore((s) => s + earned);
      setFeedback(isCorrect ? 'correct' : 'wrong');

      if (isCorrect) {
        playSfx('correct', settings.soundFxEnabled, nextCombo);
        setFloatingPts(`+${earned}${multiplier > 1 ? ` ×${multiplier}` : ''}`);
        setTimeout(() => setFloatingPts(null), 650);
      } else {
        playSfx('wrong', settings.soundFxEnabled);
        setShakeKey((k) => k + 1);
        setHearts((h) => Math.max(0, h - 1));
        // Push wrong word once to end of queue for reinforcement
        if (!retryIds.has(currentWord.id)) {
          setRetryIds((prev) => new Set(prev).add(currentWord.id));
          setQueue((q) => [...q, currentWord]);
        }
      }

      speakJapanese(currentWord.kana, { rate: settings.speechRate, voiceName: settings.voiceName });

      const entry: RoundWordResult = {
        word: currentWord,
        rating,
        isCorrect,
        responseMs,
        usedHint,
        nextDueAt,
        nextStage,
      };
      setResults((r) => [...r, entry]);
    },
    [combo, currentWord, feedback, maxCombo, onRecordWord, retryIds, settings.soundFxEnabled, settings.speechRate, settings.voiceName, showKanjiHint, showTrapHint, timeLeft]
  );

  // Countdown timer
  useEffect(() => {
    if (feedback !== 'idle' || !currentWord) return;
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          handleOutcome(false);
          return 0;
        }
        if (prev <= 4) playSfx('tick', settings.soundFxEnabled);
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [feedback, currentWord, handleOutcome, settings.soundFxEnabled]);

  // Auto-submit when tile count matches target length
  useEffect(() => {
    if (inputMode !== 'tiles' || feedback !== 'idle' || !currentWord) return;
    if (selectedTileIds.length === targetChars.length && targetChars.length > 0) {
      const ok = normalizeKanaForCompare(tileTyped) === normalizeKanaForCompare(currentWord.kana);
      handleOutcome(ok);
    }
  }, [selectedTileIds, inputMode, feedback, currentWord, targetChars.length, tileTyped, handleOutcome]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
        return;
      }
      if (feedback !== 'idle' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        if (hearts === 0) {
          finishRound(results, score, maxCombo);
        } else {
          advance();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, feedback, finishRound, hearts, maxCombo, onExit, results, score]);

  const handleTileClick = (id: string) => {
    if (feedback !== 'idle') return;
    if (selectedTileIds.includes(id)) {
      setSelectedTileIds((prev) => prev.filter((x) => x !== id));
      playSfx('click', settings.soundFxEnabled);
      return;
    }
    if (selectedTileIds.length >= targetChars.length) return;
    playSfx('click', settings.soundFxEnabled);
    setSelectedTileIds((prev) => [...prev, id]);
  };

  const handleRomajiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWord || feedback !== 'idle') return;
    const candidate = normalizeKanaForCompare(romajiConverted || romajiRaw);
    const target = normalizeKanaForCompare(currentWord.kana);
    handleOutcome(candidate === target);
  };

  const triggerHint = (type: 'kanji' | 'trap') => {
    if (hintsLeft <= 0 || feedback !== 'idle') return;
    if (type === 'kanji' && !showKanjiHint) {
      setShowKanjiHint(true);
      setHintsLeft((h) => h - 1);
      playSfx('click', settings.soundFxEnabled);
    } else if (type === 'trap' && !showTrapHint) {
      setShowTrapHint(true);
      setHintsLeft((h) => h - 1);
      playSfx('click', settings.soundFxEnabled);
    }
  };

  if (!currentWord) return null;

  const timerPct = Math.max(0, Math.min(100, (timeLeft / TIMER_SECONDS) * 100));
  const timerColor = timeLeft <= 4 ? 'bg-[#B83B30] dark:bg-[#EC7A70]' : timeLeft <= 7 ? 'bg-[#B45309] dark:bg-[#F5B05A]' : 'bg-[#24477A] dark:bg-[#6D9BE0]';
  const trapTags = currentWord.tags.filter((t) => t !== 'kanji' && t !== 'verb');

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 animate-pop">
      {/* Top Game HUD */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#E9EEF4] dark:hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-4 text-sm font-mono-num">
          <span className="text-[#475569] dark:text-[#B5C1D2]">
            {Math.min(index + 1, queue.length)} / {queue.length}
          </span>
          <span className="inline-flex items-center gap-1 text-[#B83B30] dark:text-[#EC7A70]" aria-label={`剩余生命 ${hearts}`}>
            <Heart className="w-4 h-4 fill-current" />
            <span>{hearts}</span>
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-4 h-4" />
              <span>{combo}</span>
            </span>
          )}
          <span className="text-[#1D2735] dark:text-[#E8EEF6] font-semibold">{score}</span>
        </div>
      </div>

      {/* Timer Bar */}
      <div className="h-1.5 w-full rounded-full bg-[#E2E7EE] dark:bg-[#222E40] overflow-hidden mb-6">
        <div
          className={`h-full transition-all duration-500 ease-linear ${timerColor}`}
          style={{ width: `${timerPct}%` }}
        />
      </div>

      {/* Mode Switch Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="text-sm text-[#64748B] dark:text-[#94A3B8]">
          {title} · 假名锻造 · 剩余 <span className="font-mono-num font-semibold text-[#1D2735] dark:text-[#E8EEF6]">{timeLeft}s</span>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
          <button
            type="button"
            onClick={() => setInputMode('tiles')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === 'tiles'
                ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#E8EEF6] shadow-sm'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D2735] dark:hover:text-[#E8EEF6]'
            }`}
          >
            假名方块
          </button>
          <button
            type="button"
            onClick={() => setInputMode('romaji')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputMode === 'romaji'
                ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#E8EEF6] shadow-sm'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D2735] dark:hover:text-[#E8EEF6]'
            }`}
          >
            罗马音盲打
          </button>
        </div>
      </div>

      {/* Prompt Card */}
      <div
        key={`${currentWord.id}-${shakeKey}`}
        className={`relative rounded-xl bg-white dark:bg-[#161E2B] border p-6 sm:p-8 shadow-sm transition-colors ${
          feedback === 'correct'
            ? 'border-[#1B7A58] dark:border-[#4FC497]'
            : feedback === 'wrong'
            ? 'border-[#B83B30] dark:border-[#EC7A70] animate-shake'
            : 'border-[#E2E7EE] dark:border-[#263245]'
        }`}
      >
        {floatingPts && (
          <div className="absolute right-6 top-4 font-mono-num font-bold text-[#1B7A58] dark:text-[#55CA9D] animate-float-up pointer-events-none">
            {floatingPts}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 mb-4 text-xs">
          <div className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
            <span>第 {currentWord.lesson} 课</span>
            <span aria-hidden="true">·</span>
            <span className={POS_COLOR_CLASS[currentWord.pos] ?? ''}>{currentWord.pos}</span>
            <span aria-hidden="true">·</span>
            <span>{isKatakanaWord(currentWord.kana) ? '片假名' : '平假名'}</span>
          </div>
          <button
            type="button"
            onClick={speakCurrent}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#24477A] dark:text-[#8BB4EE] hover:bg-[#EFF3F8] dark:hover:bg-[#223045] transition-colors cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>听发音</span>
          </button>
        </div>

        <div className="text-center py-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#1D2735] dark:text-[#F0F4FA] tracking-tight">
            {currentWord.meaning}
          </h2>
          {showKanjiHint && currentWord.word !== currentWord.kana && (
            <p className="mt-2 font-jp text-lg text-[#24477A] dark:text-[#8BB4EE]">
              汉字提示：{currentWord.word}
            </p>
          )}
          {showTrapHint && (
            <p className="mt-2 text-xs text-[#B45309] dark:text-[#F5B05A]">
              注意：{trapTags.length > 0 ? trapTags.map((t) => ERROR_TAG_LABELS[t]).join('、') : `共 ${targetChars.length} 个假名，首音「${targetChars[0]}」`}
            </p>
          )}
        </div>

        {/* Answer Slots for Tile Mode */}
        {inputMode === 'tiles' ? (
          <div className="mt-6">
            <div className="flex flex-wrap justify-center gap-2 mb-6 min-h-[56px]">
              {targetChars.map((_, slotIdx) => {
                const filledId = selectedTileIds[slotIdx];
                const filledChar = filledId ? tiles.find((t) => t.id === filledId)?.char : '';
                const isActive = slotIdx === selectedTileIds.length && feedback === 'idle';
                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => filledId && handleTileClick(filledId)}
                    disabled={!filledId || feedback !== 'idle'}
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-lg font-jp text-xl sm:text-2xl font-medium flex items-center justify-center border transition-all cursor-pointer disabled:cursor-default ${
                      filledChar
                        ? feedback === 'correct'
                          ? 'bg-[#E9F6F0] dark:bg-[#143026] border-[#1B7A58] dark:border-[#4FC497] text-[#145940] dark:text-[#8CE2BD]'
                          : feedback === 'wrong'
                          ? 'bg-[#FCEEEC] dark:bg-[#351B19] border-[#B83B30] dark:border-[#EC7A70] text-[#8E2B22] dark:text-[#F5A8A1]'
                          : 'bg-[#F0F4FA] dark:bg-[#223045] border-[#24477A] dark:border-[#6D9BE0] text-[#1D2735] dark:text-[#F0F4FA]'
                        : isActive
                        ? 'bg-[#F7F9FC] dark:bg-[#121926] border-[#24477A] dark:border-[#6D9BE0]'
                        : 'bg-[#F7F9FC] dark:bg-[#121926] border-[#DCE2EA] dark:border-[#2C3A4F]'
                    }`}
                  >
                    {filledChar || (isActive ? <span className="w-5 h-0.5 bg-[#24477A] dark:bg-[#6D9BE0]" /> : null)}
                  </button>
                );
              })}
            </div>

            {feedback === 'idle' && (
              <>
                <div className="flex flex-wrap justify-center gap-2.5 max-w-xl mx-auto">
                  {tiles.map((tile) => {
                    const used = selectedTileIds.includes(tile.id);
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => handleTileClick(tile.id)}
                        disabled={used}
                        className={`min-w-[48px] h-12 px-3 rounded-lg font-jp text-xl font-medium border transition-all cursor-pointer ${
                          used
                            ? 'opacity-25 bg-[#E9EEF4] dark:bg-[#121926] border-transparent cursor-default'
                            : 'bg-white dark:bg-[#1E293B] border-[#D5DCE6] dark:border-[#334155] text-[#1D2735] dark:text-[#E8EEF6] hover:border-[#24477A] dark:hover:border-[#6D9BE0] hover:-translate-y-0.5 active:translate-y-0'
                        }`}
                      >
                        {tile.char}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedTileIds((p) => p.slice(0, -1))}
                    disabled={selectedTileIds.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#EEF2F6] dark:hover:bg-[#233044] disabled:opacity-40 cursor-pointer"
                  >
                    <Delete className="w-3.5 h-3.5" />
                    <span>退格</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTileIds([])}
                    disabled={selectedTileIds.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#EEF2F6] dark:hover:bg-[#233044] disabled:opacity-40 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>清空</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerHint('kanji')}
                    disabled={hintsLeft <= 0 || showKanjiHint || currentWord.word === currentWord.kana}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#24477A] dark:text-[#8BB4EE] hover:bg-[#EFF3F8] dark:hover:bg-[#233044] disabled:opacity-40 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>显汉字 ({hintsLeft})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerHint('trap')}
                    disabled={hintsLeft <= 0 || showTrapHint}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#B45309] dark:text-[#F5B05A] hover:bg-[#FEF6E7] dark:hover:bg-[#2E2516] disabled:opacity-40 cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>标陷阱</span>
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <form onSubmit={handleRomajiSubmit} className="mt-6 max-w-md mx-auto">
            <div className="text-center font-jp text-2xl min-h-[40px] mb-3 text-[#24477A] dark:text-[#8BB4EE]">
              {romajiConverted || <span className="text-sm text-[#94A3B8]">实时转换为假名（例：sensei → せんせい）</span>}
            </div>
            <div className="flex gap-2">
              <input
                ref={romajiInputRef}
                type="text"
                value={romajiRaw}
                disabled={feedback !== 'idle'}
                onChange={(e) => setRomajiRaw(e.target.value)}
                placeholder="输入罗马音或假名..."
                className="flex-1 rounded-lg border border-[#D5DCE6] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#111824] px-4 py-3 text-base text-[#1D2735] dark:text-[#F0F4FA] focus:outline-none focus:ring-2 focus:ring-[#24477A] dark:focus:ring-[#6D9BE0]"
                autoComplete="off"
                autoCapitalize="none"
              />
              <button
                type="submit"
                disabled={feedback !== 'idle' || !romajiRaw.trim()}
                className="px-5 py-3 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-sm font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
              >
                确认
              </button>
            </div>
            {feedback === 'idle' && (
              <div className="mt-4 flex justify-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => triggerHint('kanji')}
                  disabled={hintsLeft <= 0 || showKanjiHint || currentWord.word === currentWord.kana}
                  className="inline-flex items-center gap-1 text-[#24477A] dark:text-[#8BB4EE] disabled:opacity-40 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>显汉字 ({hintsLeft})</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerHint('trap')}
                  disabled={hintsLeft <= 0 || showTrapHint}
                  className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F5B05A] disabled:opacity-40 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>标陷阱</span>
                </button>
              </div>
            )}
          </form>
        )}

        {/* Answer Reveal Drawer */}
        {feedback !== 'idle' && (
          <div className="mt-6 pt-5 border-t border-[#E2E7EE] dark:border-[#263245] animate-pop">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold mb-1">
                  {feedback === 'correct' ? (
                    <span className="text-[#1B7A58] dark:text-[#55CA9D]">拼写正确 · 已推进复习周期</span>
                  ) : (
                    <span className="text-[#B83B30] dark:text-[#EC7A70]">正确答案已记入末尾回炉</span>
                  )}
                </div>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-jp text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{currentWord.word}</span>
                  <span className="font-jp text-base text-[#24477A] dark:text-[#8BB4EE]">{currentWord.kana}</span>
                  <span className="text-xs font-mono-num text-[#64748B] dark:text-[#94A3B8]">{currentWord.romaji} · [{currentWord.pitch}]</span>
                </div>
                <p className="mt-2 font-jp text-sm text-[#334155] dark:text-[#CBD5E1]">{currentWord.exampleJp}</p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{currentWord.exampleZh}</p>
                {results.length > 0 && (
                  <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    当前记忆阶段：{EBBINGHAUS_STAGES[results[results.length - 1].nextStage]?.short}（{EBBINGHAUS_STAGES[results[results.length - 1].nextStage]?.label}）
                  </p>
                )}
              </div>
              <div className="flex flex-col items-start sm:items-end gap-3">
                <PitchAccentChart kana={currentWord.kana} pitch={currentWord.pitch} compact />
                <button
                  type="button"
                  onClick={() => (hearts === 0 ? finishRound(results, score, maxCombo) : advance())}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{hearts === 0 ? '查看结算' : index + 1 >= queue.length ? '完成关卡' : '下一题 (Enter)'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
