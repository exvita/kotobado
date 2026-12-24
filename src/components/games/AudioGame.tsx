import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flame, Turtle, Volume2 } from 'lucide-react';
import type { RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { ALL_WORDS, POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { computeRating } from '../../services/srs';
import { PitchAccentChart, WaveformBars } from '../JapaneseUI';

type AudioStage = 'meaning' | 'kana' | 'sentence';

interface AudioQuestion {
  word: VocabWord;
  stage: AudioStage;
  options: VocabWord[];
}

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function pickDistractors(target: VocabWord, pool: VocabWord[]): VocabWord[] {
  const candidates = pool.filter((w) => w.id !== target.id);
  const similar = candidates.filter(
    (w) => Math.abs(w.kana.length - target.kana.length) <= 1 || w.kana[0] === target.kana[0] || w.pos === target.pos
  );
  const chosen: VocabWord[] = [];
  for (const w of shuffle(similar)) {
    if (chosen.length >= 3) break;
    if (!chosen.some((x) => x.id === w.id || x.meaning === target.meaning)) chosen.push(w);
  }
  for (const w of shuffle(ALL_WORDS)) {
    if (chosen.length >= 3) break;
    if (w.id !== target.id && !chosen.some((x) => x.id === w.id || x.meaning === target.meaning)) {
      chosen.push(w);
    }
  }
  return shuffle([target, ...chosen]);
}

interface Props {
  title: string;
  lesson?: number;
  words: VocabWord[];
  settings: UserSettings;
  onRecordWord: (word: VocabWord, isCorrect: boolean, responseMs: number, usedHint: boolean, mode: 'audio') => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const AudioGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const questions = useMemo<AudioQuestion[]>(() => {
    const base = shuffle(words).slice(0, Math.min(10, words.length));
    return base.map((word, idx) => {
      const stage: AudioStage = idx < 5 ? 'meaning' : idx < 8 ? 'kana' : 'sentence';
      return { word, stage, options: pickDistractors(word, words) };
    });
  }, [words]);

  const [index, setIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [playCount, setPlayCount] = useState(0);
  const [usedSlow, setUsedSlow] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [results, setResults] = useState<RoundWordResult[]>([]);

  const questionStartRef = useRef(Date.now());
  const sessionStartRef = useRef(Date.now());
  const current = questions[index];

  const playAudio = useCallback(
    (slow = false) => {
      if (!current) return;
      if (slow) setUsedSlow(true);
      setPlayCount((c) => c + 1);
      const text = current.stage === 'sentence' ? current.word.exampleJp : current.word.kana;
      speakJapanese(text, {
        rate: slow ? 0.72 : settings.speechRate,
        voiceName: settings.voiceName,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    },
    [current, settings.speechRate, settings.voiceName]
  );

  useEffect(() => {
    if (!current) return;
    setSelectedId(null);
    setPlayCount(0);
    setUsedSlow(false);
    questionStartRef.current = Date.now();
    const timer = window.setTimeout(() => {
      const text = current.stage === 'sentence' ? current.word.exampleJp : current.word.kana;
      speakJapanese(text, {
        rate: settings.speechRate,
        voiceName: settings.voiceName,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [index, current, settings.speechRate, settings.voiceName]);

  const handleSelect = useCallback(
    (opt: VocabWord) => {
      if (!current || selectedId) return;
      const isCorrect = opt.id === current.word.id;
      const responseMs = Date.now() - questionStartRef.current;
      const usedHint = usedSlow || playCount > 2;
      const rating = computeRating(isCorrect, responseMs, usedHint, 'audio');
      const { nextDueAt, nextStage } = onRecordWord(current.word, isCorrect, responseMs, usedHint, 'audio');

      setSelectedId(opt.id);
      const nextCombo = isCorrect ? combo + 1 : 0;
      const nextMax = Math.max(maxCombo, nextCombo);
      const earned = isCorrect ? Math.round(100 * (nextCombo >= 5 ? 2 : nextCombo >= 3 ? 1.5 : 1)) : 0;
      setCombo(nextCombo);
      setMaxCombo(nextMax);
      setScore((s) => s + earned);
      playSfx(isCorrect ? 'correct' : 'wrong', settings.soundFxEnabled, nextCombo);

      setResults((r) => [...r, { word: current.word, rating, isCorrect, responseMs, usedHint, nextDueAt, nextStage }]);
    },
    [combo, current, maxCombo, onRecordWord, playCount, selectedId, settings.soundFxEnabled, usedSlow]
  );

  const handleNext = useCallback(() => {
    if (index + 1 >= questions.length) {
      playSfx('victory', settings.soundFxEnabled);
      const correctCount = results.filter((r) => r.isCorrect).length;
      const ratio = correctCount / Math.max(1, questions.length);
      onComplete({
        mode: 'audio',
        lesson,
        title,
        score,
        maxCombo,
        durationSec: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
        correctCount,
        totalCount: questions.length,
        stars: ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= 0.45 ? 1 : 0,
        results,
      });
    } else {
      setIndex((i) => i + 1);
    }
  }, [index, lesson, maxCombo, onComplete, questions.length, results, score, settings.soundFxEnabled, title]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
        return;
      }
      if (!current) return;
      if (e.key === ' ') {
        e.preventDefault();
        playAudio(false);
      } else if (e.key.toLowerCase() === 's') {
        playAudio(true);
      } else if (!selectedId && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (current.options[idx]) handleSelect(current.options[idx]);
      } else if (selectedId && e.key === 'Enter') {
        handleNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, handleNext, handleSelect, onExit, playAudio, selectedId]);

  if (!current) return null;

  const stageLabel =
    current.stage === 'meaning'
      ? '阶段 1 · 盲听选义'
      : current.stage === 'kana'
      ? '阶段 2 · 听音辨假名'
      : '阶段 3 · 听句捕词';

  const maskedExample = current.word.exampleJp.replace(current.word.word, '（　　　）').replace(current.word.kana, '（　　　）');

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 animate-pop">
      {/* HUD */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#E9EEF4] dark:hover:bg-[#1E293B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-4 text-sm font-mono-num">
          <span className="text-[#475569] dark:text-[#B5C1D2]">{index + 1} / {questions.length}</span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-4 h-4" />
              <span>{combo}</span>
            </span>
          )}
          <span className="font-semibold text-[#1D2735] dark:text-[#E8EEF6]">{score}</span>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-[#E2E7EE] dark:bg-[#222E40] overflow-hidden mb-6">
        <div
          className="h-full bg-[#24477A] dark:bg-[#6D9BE0] transition-all duration-300"
          style={{ width: `${((index + (selectedId ? 1 : 0)) / questions.length) * 100}%` }}
        />
      </div>

      {/* Main Audio Card */}
      <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8] mb-6">
          <span>{title} · {stageLabel}</span>
          <span>Space 重播 · S 慢速 · 1–4 选答</span>
        </div>

        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => playAudio(false)}
            className="w-24 h-24 rounded-full bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] flex flex-col items-center justify-center shadow-md hover:scale-105 active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#24477A]/30"
            aria-label="播放日语发音"
          >
            {isSpeaking ? <WaveformBars active={true} /> : <Volume2 className="w-9 h-9" />}
          </button>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => playAudio(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#DCE2EA] dark:border-[#2C3A4F] hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>重播 ({settings.speechRate}x)</span>
            </button>
            <button
              type="button"
              onClick={() => playAudio(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#DCE2EA] dark:border-[#2C3A4F] hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer"
            >
              <Turtle className="w-3.5 h-3.5" />
              <span>慢速 (0.72x)</span>
            </button>
          </div>

          {current.stage === 'sentence' && (
            <p className="mt-5 font-jp text-lg text-[#1D2735] dark:text-[#F0F4FA] bg-[#F5F7FA] dark:bg-[#111824] px-5 py-3 rounded-lg">
              {selectedId ? current.word.exampleJp : maskedExample}
            </p>
          )}
        </div>

        {/* 2x2 Options */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {current.options.map((opt, idx) => {
            const isChosen = selectedId === opt.id;
            const isTarget = opt.id === current.word.id;
            let stateStyle = 'bg-[#F8FAFC] dark:bg-[#121926] border-[#E2E7EE] dark:border-[#263245] hover:border-[#24477A] dark:hover:border-[#6D9BE0] text-[#1D2735] dark:text-[#E8EEF6]';
            if (selectedId) {
              if (isTarget) {
                stateStyle = 'bg-[#E9F6F0] dark:bg-[#143026] border-[#1B7A58] dark:border-[#4FC497] text-[#145940] dark:text-[#8CE2BD]';
              } else if (isChosen) {
                stateStyle = 'bg-[#FCEEEC] dark:bg-[#351B19] border-[#B83B30] dark:border-[#EC7A70] text-[#8E2B22] dark:text-[#F5A8A1]';
              } else {
                stateStyle = 'opacity-50 bg-[#F8FAFC] dark:bg-[#121926] border-[#E2E7EE] dark:border-[#263245]';
              }
            }
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!!selectedId}
                onClick={() => handleSelect(opt)}
                className={`min-h-[60px] px-4 py-3 rounded-xl border text-left transition-all flex items-center gap-3 cursor-pointer disabled:cursor-default ${stateStyle}`}
              >
                <span className="font-mono-num text-xs opacity-60 shrink-0">{idx + 1}</span>
                <div className="min-w-0">
                  <div className={`font-medium truncate ${current.stage === 'meaning' ? 'text-base' : 'font-jp text-lg'}`}>
                    {current.stage === 'meaning' ? opt.meaning : opt.kana}
                  </div>
                  {selectedId && (
                    <div className="text-xs opacity-75 truncate">
                      {current.stage === 'meaning' ? opt.kana : opt.meaning}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Reveal Pitch Contour */}
        {selectedId && (
          <div className="mt-6 pt-5 border-t border-[#E2E7EE] dark:border-[#263245] flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-pop">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] mb-1">
                <span className={POS_COLOR_CLASS[current.word.pos] ?? ''}>{current.word.pos}</span>
                <span aria-hidden="true">·</span>
                <span>{current.word.romaji}</span>
                <span aria-hidden="true">·</span>
                <span>声调 [{current.word.pitch}] 型</span>
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-jp text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{current.word.word}</span>
                <span className="text-sm text-[#475569] dark:text-[#CBD5E1]">{current.word.meaning}</span>
              </div>
              <p className="mt-1.5 font-jp text-sm text-[#334155] dark:text-[#CBD5E1]">{current.word.exampleJp}</p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{current.word.exampleZh}</p>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-3">
              <PitchAccentChart kana={current.word.kana} pitch={current.word.pitch} compact />
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
              >
                {index + 1 >= questions.length ? '查看结算' : '下一题 (Enter)'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
