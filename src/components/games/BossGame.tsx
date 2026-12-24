import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flame, Shield, Volume2 } from 'lucide-react';
import type { RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { ALL_WORDS, POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { computeRating } from '../../services/srs';
import { PitchAccentChart } from '../JapaneseUI';

type BossTaskKind = 'meaning' | 'audio' | 'sentence' | 'kanji';

interface BossStep {
  word: VocabWord;
  kind: BossTaskKind;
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

function buildOptions(target: VocabWord, pool: VocabWord[]): VocabWord[] {
  const opts: VocabWord[] = [target];
  for (const w of shuffle([...pool, ...ALL_WORDS])) {
    if (opts.length >= 4) break;
    if (!opts.some((x) => x.id === w.id || x.meaning === target.meaning)) {
      opts.push(w);
    }
  }
  return shuffle(opts);
}

interface Props {
  title: string;
  lesson?: number;
  words: VocabWord[];
  settings: UserSettings;
  onRecordWord: (word: VocabWord, isCorrect: boolean, responseMs: number, usedHint: boolean, mode: 'boss') => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const BossGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const steps = useMemo<BossStep[]>(() => {
    const list = shuffle(words).slice(0, Math.min(12, words.length));
    const kinds: BossTaskKind[] = ['meaning', 'audio', 'kanji', 'sentence'];
    return list.map((word, idx) => {
      let kind = kinds[idx % kinds.length];
      if (kind === 'kanji' && word.word === word.kana) kind = 'meaning';
      return { word, kind, options: buildOptions(word, words) };
    });
  }, [words]);

  const [index, setIndex] = useState(0);
  const [bossHp, setBossHp] = useState(100);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [results, setResults] = useState<RoundWordResult[]>([]);
  const questionStartRef = useRef(Date.now());
  const sessionStartRef = useRef(Date.now());

  const current = steps[index];

  useEffect(() => {
    if (!current) return;
    setSelectedId(null);
    questionStartRef.current = Date.now();
    if (current.kind === 'audio' || settings.autoPlayAudio) {
      speakJapanese(current.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
    }
  }, [index, current, settings.autoPlayAudio, settings.speechRate, settings.voiceName]);

  const handleChoose = useCallback(
    (opt: VocabWord) => {
      if (!current || selectedId) return;
      const isCorrect = opt.id === current.word.id;
      const responseMs = Date.now() - questionStartRef.current;
      const rating = computeRating(isCorrect, responseMs, false, 'boss');
      const { nextDueAt, nextStage } = onRecordWord(current.word, isCorrect, responseMs, false, 'boss');

      setSelectedId(opt.id);
      const nextCombo = isCorrect ? combo + 1 : 0;
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));

      const dmg = Math.ceil(100 / Math.max(1, steps.length));
      if (isCorrect) {
        setBossHp((hp) => Math.max(0, hp - dmg));
        setScore((s) => s + 120 + nextCombo * 20);
        playSfx('correct', settings.soundFxEnabled, nextCombo);
      } else {
        setBossHp((hp) => Math.min(100, hp + 4));
        playSfx('wrong', settings.soundFxEnabled);
      }
      setResults((r) => [...r, { word: current.word, rating, isCorrect, responseMs, usedHint: false, nextDueAt, nextStage }]);
    },
    [combo, current, onRecordWord, selectedId, settings.soundFxEnabled, steps.length]
  );

  const handleNext = () => {
    if (index + 1 >= steps.length) {
      playSfx('victory', settings.soundFxEnabled);
      const correctCount = results.filter((r) => r.isCorrect).length;
      const ratio = correctCount / Math.max(1, steps.length);
      onComplete({
        mode: 'boss',
        lesson,
        title,
        score,
        maxCombo,
        durationSec: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
        correctCount,
        totalCount: steps.length,
        stars: ratio >= 0.9 ? 3 : ratio >= 0.7 ? 2 : ratio >= 0.5 ? 1 : 0,
        results,
      });
    } else {
      setIndex((i) => i + 1);
    }
  };

  if (!current) return null;

  const taskTitle: Record<BossTaskKind, string> = {
    meaning: '词义快问',
    audio: '盲听识别',
    kanji: '汉字读音',
    sentence: '语境填空',
  };

  const maskedSentence = current.word.exampleJp.replace(current.word.word, '（　　）').replace(current.word.kana, '（　　）');

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 animate-pop">
      <div className="flex items-center justify-between gap-4 mb-5">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#475569] dark:text-[#B5C1D2] hover:bg-[#E9EEF4] dark:hover:bg-[#1E293B] cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-4 text-sm font-mono-num">
          <span className="inline-flex items-center gap-1.5 text-[#B83B30] dark:text-[#EC7A70] font-semibold">
            <Shield className="w-4 h-4" />
            <span>防线 {bossHp}%</span>
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-1 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-4 h-4" />
              <span>{combo}</span>
            </span>
          )}
          <span className="font-semibold text-[#1D2735] dark:text-[#E8EEF6]">{score}</span>
        </div>
      </div>

      {/* Boss Bar */}
      <div className="h-2.5 w-full rounded-full bg-[#E2E7EE] dark:bg-[#222E40] overflow-hidden mb-6">
        <div
          className="h-full bg-[#B83B30] dark:bg-[#EC7A70] transition-all duration-300"
          style={{ width: `${bossHp}%` }}
        />
      </div>

      <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8] mb-6">
          <span>{title} · {taskTitle[current.kind]} · {index + 1} / {steps.length}</span>
          <button
            type="button"
            onClick={() => speakJapanese(current.kind === 'sentence' ? current.word.exampleJp : current.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName })}
            className="inline-flex items-center gap-1 text-[#24477A] dark:text-[#8BB4EE] cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>播放发音</span>
          </button>
        </div>

        <div className="text-center py-3">
          {current.kind === 'meaning' && (
            <>
              <div className="font-jp text-4xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{current.word.word}</div>
              <div className="mt-1 font-jp text-base text-[#64748B] dark:text-[#94A3B8]">{current.word.kana}</div>
            </>
          )}
          {current.kind === 'kanji' && (
            <>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mb-2">选择正确假名读音</div>
              <div className="font-jp text-4xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{current.word.word}</div>
            </>
          )}
          {current.kind === 'audio' && (
            <button
              type="button"
              onClick={() => speakJapanese(current.word.kana, { rate: settings.speechRate, voiceName: settings.voiceName })}
              className="mx-auto w-20 h-20 rounded-full bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
            >
              <Volume2 className="w-8 h-8" />
            </button>
          )}
          {current.kind === 'sentence' && (
            <>
              <p className="font-jp text-xl font-medium text-[#1D2735] dark:text-[#F0F4FA]">{maskedSentence}</p>
              <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8]">{current.word.exampleZh}</p>
            </>
          )}
        </div>

        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {current.options.map((opt) => {
            const isTarget = opt.id === current.word.id;
            const isChosen = selectedId === opt.id;
            let cls = 'bg-[#F8FAFC] dark:bg-[#121926] border-[#E2E7EE] dark:border-[#263245] hover:border-[#24477A] dark:hover:border-[#6D9BE0]';
            if (selectedId) {
              if (isTarget) cls = 'bg-[#E9F6F0] dark:bg-[#143026] border-[#1B7A58] dark:border-[#4FC497] text-[#145940] dark:text-[#8CE2BD]';
              else if (isChosen) cls = 'bg-[#FCEEEC] dark:bg-[#351B19] border-[#B83B30] dark:border-[#EC7A70] text-[#8E2B22] dark:text-[#F5A8A1]';
              else cls = 'opacity-45 bg-[#F8FAFC] dark:bg-[#121926] border-[#E2E7EE] dark:border-[#263245]';
            }
            const label =
              current.kind === 'kanji'
                ? opt.kana
                : current.kind === 'sentence'
                ? opt.word
                : opt.meaning;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!!selectedId}
                onClick={() => handleChoose(opt)}
                className={`min-h-[58px] px-4 py-3 rounded-xl border text-left transition-all cursor-pointer disabled:cursor-default ${cls}`}
              >
                <span className={`font-medium text-base ${current.kind === 'kanji' || current.kind === 'sentence' ? 'font-jp text-lg' : ''}`}>
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        {selectedId && (
          <div className="mt-6 pt-5 border-t border-[#E2E7EE] dark:border-[#263245] flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-pop">
            <div>
              <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span className={POS_COLOR_CLASS[current.word.pos] ?? ''}>{current.word.pos}</span> · {current.word.meaning}
              </div>
              <div className="font-jp text-xl font-bold text-[#1D2735] dark:text-[#F0F4FA] mt-0.5">
                {current.word.word}（{current.word.kana}）
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">{current.word.exampleJp}</p>
            </div>
            <div className="flex items-center gap-4">
              <PitchAccentChart kana={current.word.kana} pitch={current.word.pitch} compact />
              <button
                type="button"
                onClick={handleNext}
                className="px-5 py-2.5 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                {index + 1 >= steps.length ? '查看印章' : '继续'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
