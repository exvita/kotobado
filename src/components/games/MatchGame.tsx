import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flame, Shuffle, Volume2 } from 'lucide-react';
import type { MatchMode, RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { computeRating } from '../../services/srs';

const GAME_DURATION = 90;
const BOARD_PAIRS = 6;

interface MatchTile {
  uid: string;
  wordId: string;
  side: 'left' | 'right';
  text: string;
  sub?: string;
  pos: string;
  kanaToSpeak?: string;
}

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function makePair(word: VocabWord, mode: MatchMode): [MatchTile, MatchTile] {
  const useKanjiKana = mode === 'kanji-kana' && word.kanji && word.word !== word.kana;
  if (useKanjiKana) {
    return [
      { uid: `${word.id}-L`, wordId: word.id, side: 'left', text: word.word, pos: word.pos, kanaToSpeak: word.kana },
      { uid: `${word.id}-R`, wordId: word.id, side: 'right', text: word.kana, sub: word.meaning, pos: word.pos, kanaToSpeak: word.kana },
    ];
  }
  return [
    { uid: `${word.id}-L`, wordId: word.id, side: 'left', text: word.word, sub: word.word !== word.kana ? word.kana : undefined, pos: word.pos, kanaToSpeak: word.kana },
    { uid: `${word.id}-R`, wordId: word.id, side: 'right', text: word.meaning, pos: word.pos },
  ];
}

interface Props {
  title: string;
  lesson?: number;
  words: VocabWord[];
  settings: UserSettings;
  onRecordWord: (word: VocabWord, isCorrect: boolean, responseMs: number, usedHint: boolean, mode: 'match') => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const MatchGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const [matchMode, setMatchMode] = useState<MatchMode>(settings.matchMode);
  const [speakOnTap, setSpeakOnTap] = useState(true);
  const [pool, setPool] = useState<VocabWord[]>([]);
  const [leftTiles, setLeftTiles] = useState<MatchTile[]>([]);
  const [rightTiles, setRightTiles] = useState<MatchTile[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [errorPair, setErrorPair] = useState<string[]>([]);
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set());
  const [missedIds, setMissedIds] = useState<Set<string>>(new Set());
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [shufflesLeft, setShufflesLeft] = useState(2);
  const [results, setResults] = useState<RoundWordResult[]>([]);
  const [bonusToast, setBonusToast] = useState<string | null>(null);

  const sessionStartRef = useRef(Date.now());
  const lastMatchRef = useRef(Date.now());
  const finishedRef = useRef(false);

  const wordMap = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);

  const initBoard = useCallback((mode: MatchMode) => {
    const deck = shuffle(words).slice(0, Math.min(words.length, 16));
    const initial = deck.slice(0, Math.min(BOARD_PAIRS, deck.length));
    const rest = deck.slice(initial.length);
    const pairs = initial.map((w) => makePair(w, mode));
    setPool(rest);
    setLeftTiles(shuffle(pairs.map((p) => p[0])));
    setRightTiles(shuffle(pairs.map((p) => p[1])));
    setSelectedUid(null);
    setErrorPair([]);
    setMatchedIds(new Set());
    setMissedIds(new Set());
    setTimeLeft(GAME_DURATION);
    setScore(0);
    setCombo(0);
    setMaxCombo(0);
    setResults([]);
    setShufflesLeft(2);
    sessionStartRef.current = Date.now();
    lastMatchRef.current = Date.now();
    finishedRef.current = false;
  }, [words]);

  useEffect(() => {
    initBoard(matchMode);
  }, [matchMode, initBoard]);

  const finish = useCallback(
    (finalResults: RoundWordResult[], finalScore: number, finalMaxCombo: number, totalTarget: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      playSfx('victory', settings.soundFxEnabled);
      const correctCount = finalResults.filter((r) => r.isCorrect).length;
      const ratio = correctCount / Math.max(1, totalTarget);
      const stars = ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= 0.4 ? 1 : 0;
      onComplete({
        mode: 'match',
        lesson,
        title,
        score: finalScore,
        maxCombo: finalMaxCombo,
        durationSec: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
        correctCount,
        totalCount: totalTarget,
        stars,
        results: finalResults,
      });
    },
    [lesson, onComplete, settings.soundFxEnabled, title]
  );

  // Timer
  useEffect(() => {
    const targetCount = Math.min(words.length, 16);
    const t = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(t);
          finish(results, score, maxCombo, targetCount);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [finish, maxCombo, results, score, words.length]);

  const totalTarget = Math.min(words.length, 16);

  const handleTileTap = (tile: MatchTile) => {
    if (errorPair.length > 0) return;
    if (speakOnTap && tile.kanaToSpeak) {
      speakJapanese(tile.kanaToSpeak, { rate: settings.speechRate, voiceName: settings.voiceName });
    }
    if (!selectedUid) {
      setSelectedUid(tile.uid);
      playSfx('click', settings.soundFxEnabled);
      return;
    }
    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }
    const allTiles = [...leftTiles, ...rightTiles];
    const first = allTiles.find((t) => t.uid === selectedUid);
    if (!first) {
      setSelectedUid(tile.uid);
      return;
    }
    if (first.side === tile.side) {
      setSelectedUid(tile.uid);
      playSfx('click', settings.soundFxEnabled);
      return;
    }

    const now = Date.now();
    if (first.wordId === tile.wordId) {
      // Matched!
      const elapsed = now - lastMatchRef.current;
      lastMatchRef.current = now;
      const isRapid = elapsed <= 3200;
      const nextCombo = combo + 1;
      const nextMax = Math.max(maxCombo, nextCombo);
      const earned = Math.round((isRapid ? 140 : 100) * (nextCombo >= 6 ? 2 : nextCombo >= 3 ? 1.5 : 1));
      setCombo(nextCombo);
      setMaxCombo(nextMax);
      setScore((s) => s + earned);
      setSelectedUid(null);
      playSfx('match', settings.soundFxEnabled, nextCombo);

      if (nextCombo > 0 && nextCombo % 3 === 0 && isRapid) {
        setTimeLeft((t) => Math.min(GAME_DURATION + 15, t + 3));
        setBonusToast('连击加速 +3s');
        setTimeout(() => setBonusToast(null), 900);
      }

      const w = wordMap.get(tile.wordId);
      let updatedResults = results;
      if (w) {
        const hadMiss = missedIds.has(w.id);
        const rating = computeRating(!hadMiss, elapsed, false, 'match');
        const { nextDueAt, nextStage } = onRecordWord(w, !hadMiss, elapsed, false, 'match');
        updatedResults = [...results, { word: w, rating, isCorrect: !hadMiss, responseMs: elapsed, usedHint: false, nextDueAt, nextStage }];
        setResults(updatedResults);
      }

      const nextMatched = new Set(matchedIds).add(tile.wordId);
      setMatchedIds(nextMatched);

      // Refill after 260ms or finish
      setTimeout(() => {
        if (pool.length > 0) {
          const [nextWord, ...rest] = pool;
          const [nl, nr] = makePair(nextWord, matchMode);
          setPool(rest);
          setLeftTiles((prev) => prev.map((t) => (t.wordId === tile.wordId ? nl : t)));
          setRightTiles((prev) => prev.map((t) => (t.wordId === tile.wordId ? nr : t)));
        } else {
          const remLeft = leftTiles.filter((t) => t.wordId !== tile.wordId);
          const remRight = rightTiles.filter((t) => t.wordId !== tile.wordId);
          setLeftTiles(remLeft);
          setRightTiles(remRight);
          if (remLeft.length === 0) {
            finish(updatedResults, score + earned, nextMax, totalTarget);
          }
        }
      }, 240);
    } else {
      // Mismatch
      setCombo(0);
      setTimeLeft((t) => Math.max(1, t - 2));
      setErrorPair([first.uid, tile.uid]);
      setMissedIds((prev) => new Set(prev).add(first.wordId).add(tile.wordId));
      playSfx('wrong', settings.soundFxEnabled);
      const speakTarget = first.kanaToSpeak || tile.kanaToSpeak;
      if (speakTarget) speakJapanese(speakTarget, { rate: settings.speechRate, voiceName: settings.voiceName });
      setTimeout(() => {
        setErrorPair([]);
        setSelectedUid(null);
      }, 360);
    }
  };

  const handleShuffle = () => {
    if (shufflesLeft <= 0) return;
    setLeftTiles((p) => shuffle(p));
    setRightTiles((p) => shuffle(p));
    setShufflesLeft((s) => s - 1);
    playSfx('click', settings.soundFxEnabled);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 animate-pop">
      {/* Top HUD */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#E9EEF4] dark:hover:bg-[#1E293B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-4 text-sm font-mono-num">
          <span className="text-[#475569] dark:text-[#B5C1D2]">
            {matchedIds.size} / {totalTarget} 对
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-4 h-4" />
              <span>{combo}</span>
            </span>
          )}
          <span className={`font-semibold ${timeLeft <= 12 ? 'text-[#B83B30] dark:text-[#EC7A70]' : 'text-[#24477A] dark:text-[#7DA8E8]'}`}>
            {timeLeft}s
          </span>
          <span className="font-semibold text-[#1D2735] dark:text-[#E8EEF6]">{score}</span>
        </div>
      </div>

      {/* Time bar */}
      <div className="h-1.5 w-full rounded-full bg-[#E2E7EE] dark:bg-[#222E40] overflow-hidden mb-5">
        <div
          className={`h-full transition-all duration-500 ${timeLeft <= 12 ? 'bg-[#B83B30]' : 'bg-[#1B7A58] dark:bg-[#4FC497]'}`}
          style={{ width: `${Math.min(100, (timeLeft / GAME_DURATION) * 100)}%` }}
        />
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
          <button
            type="button"
            onClick={() => setMatchMode('jp-zh')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              matchMode === 'jp-zh' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#E8EEF6] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            日文 ↔ 中文
          </button>
          <button
            type="button"
            onClick={() => setMatchMode('kanji-kana')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              matchMode === 'kanji-kana' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#E8EEF6] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            汉字 ↔ 假名
          </button>
        </div>

        <div className="flex items-center gap-3">
          {bonusToast && (
            <span className="text-xs font-semibold text-[#1B7A58] dark:text-[#55CA9D] animate-pop">{bonusToast}</span>
          )}
          <button
            type="button"
            onClick={() => setSpeakOnTap((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              speakOnTap
                ? 'bg-[#EFF3F8] dark:bg-[#223045] border-[#C7D6EA] dark:border-[#395070] text-[#24477A] dark:text-[#8BB4EE]'
                : 'bg-white dark:bg-[#161E2B] border-[#DCE2EA] dark:border-[#2C3A4F] text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>点选朗读</span>
          </button>
          <button
            type="button"
            onClick={handleShuffle}
            disabled={shufflesLeft <= 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[#475569] dark:text-[#B5C1D2] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>洗牌 ({shufflesLeft})</span>
          </button>
        </div>
      </div>

      {/* Match Grid */}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <div className="space-y-2.5 sm:space-y-3">
          {leftTiles.map((tile) => {
            const isSelected = selectedUid === tile.uid;
            const isError = errorPair.includes(tile.uid);
            return (
              <button
                key={tile.uid}
                type="button"
                onClick={() => handleTileTap(tile)}
                className={`w-full min-h-[68px] sm:min-h-[76px] px-4 py-3 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
                  isError
                    ? 'bg-[#FCEEEC] dark:bg-[#351B19] border-[#B83B30] dark:border-[#EC7A70] animate-shake'
                    : isSelected
                    ? 'bg-[#EFF3F8] dark:bg-[#22324A] border-[#24477A] dark:border-[#6D9BE0] scale-[1.02]'
                    : 'bg-white dark:bg-[#161E2B] border-[#E2E7EE] dark:border-[#263245] hover:border-[#9AB1D1] dark:hover:border-[#49638A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-jp text-lg sm:text-xl font-medium text-[#1D2735] dark:text-[#F0F4FA] truncate">
                    {tile.text}
                  </span>
                  <span className={`text-[11px] shrink-0 ${POS_COLOR_CLASS[tile.pos] ?? 'text-[#64748B]'}`}>{tile.pos}</span>
                </div>
                {tile.sub && (
                  <div className="mt-0.5 font-jp text-xs text-[#64748B] dark:text-[#94A3B8] truncate">{tile.sub}</div>
                )}
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5 sm:space-y-3">
          {rightTiles.map((tile) => {
            const isSelected = selectedUid === tile.uid;
            const isError = errorPair.includes(tile.uid);
            return (
              <button
                key={tile.uid}
                type="button"
                onClick={() => handleTileTap(tile)}
                className={`w-full min-h-[68px] sm:min-h-[76px] px-4 py-3 rounded-xl border text-left transition-all duration-150 cursor-pointer flex flex-col justify-center ${
                  isError
                    ? 'bg-[#FCEEEC] dark:bg-[#351B19] border-[#B83B30] dark:border-[#EC7A70] animate-shake'
                    : isSelected
                    ? 'bg-[#EFF3F8] dark:bg-[#22324A] border-[#24477A] dark:border-[#6D9BE0] scale-[1.02]'
                    : 'bg-white dark:bg-[#161E2B] border-[#E2E7EE] dark:border-[#263245] hover:border-[#9AB1D1] dark:hover:border-[#49638A]'
                }`}
              >
                <span className={`text-base sm:text-lg font-medium text-[#1D2735] dark:text-[#F0F4FA] truncate ${matchMode === 'kanji-kana' ? 'font-jp' : ''}`}>
                  {tile.text}
                </span>
                {matchMode === 'kanji-kana' && tile.sub && (
                  <span className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate">{tile.sub}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
        {title} · {matchMode === 'jp-zh' ? '点选左侧日语与右侧中文配对' : '点选汉字与其对应假名读音（外来语匹配中文）'} · 错误扣 2 秒
      </p>
    </div>
  );
};
