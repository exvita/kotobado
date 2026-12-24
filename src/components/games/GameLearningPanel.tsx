import React from 'react';
import { Volume2 } from 'lucide-react';
import type { UserSettings, VocabWord } from '../../types';
import { speakJapanese } from '../../services/audio';
import { PitchAccentChart } from '../JapaneseUI';

export interface GameWordEntry {
  word: VocabWord;
  status: 'cleared' | 'missed' | 'pending';
  meta?: string; // e.g. '2', '第 1 对', etc.
}

interface Props {
  cardTitle?: string;
  latestWord: VocabWord | null;
  emptyPromptTitle?: string;
  emptyPromptDesc?: string;
  statsTitle?: string;
  progressDone: number;
  progressTotal: number;
  accuracyPct?: number;
  maxCombo?: number;
  score?: number;
  entries?: GameWordEntry[];
  settings: UserSettings;
  landmarkName?: string;
}

export const GameLearningPanel: React.FC<Props> = ({
  cardTitle = '最新学习词卡',
  latestWord,
  emptyPromptTitle = '开始挑战后显示读音释义卡',
  emptyPromptDesc = '每完成一个单词，这里会展示假名、声调图与例句，点击任意已解锁词卡可随时重听发音。',
  statsTitle = '本局相关内容统计',
  progressDone,
  progressTotal,
  accuracyPct,
  maxCombo = 0,
  score = 0,
  entries = [],
  settings,
  landmarkName,
}) => {
  const safeTotal = Math.max(1, progressTotal);
  const progressPct = Math.min(100, Math.round((progressDone / safeTotal) * 100));

  return (
    <div className="mt-3 space-y-3">
      {/* Latest Word Pronunciation & Meaning Card (matches 2048 card style) */}
      <div className="rounded-xl bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] mb-2">
          <span>
            {cardTitle}
            {latestWord ? ` · 第 ${latestWord.lesson} 课` : ''}
          </span>
          {latestWord ? (
            <button
              type="button"
              onClick={() =>
                speakJapanese(latestWord.kana, {
                  rate: settings.speechRate,
                  voiceName: settings.voiceName,
                })
              }
              className="inline-flex items-center gap-1 text-[#24477A] dark:text-[#8BB4EE] font-medium cursor-pointer active:opacity-75"
            >
              <Volume2 className="w-4 h-4" />
              <span>朗读</span>
            </button>
          ) : (
            landmarkName && <span className="opacity-75">{landmarkName}</span>
          )}
        </div>

        {latestWord ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-jp text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA] leading-tight">
                  {latestWord.word}
                </div>
                <div className="font-jp text-sm text-[#24477A] dark:text-[#8BB4EE] mt-0.5">
                  {latestWord.kana} · {latestWord.meaning}
                </div>
                {settings.showRomaji && (
                  <div className="font-mono-num text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {latestWord.romaji} · {latestWord.pos}
                  </div>
                )}
              </div>
              <div className="shrink-0">
                <PitchAccentChart kana={latestWord.kana} pitch={latestWord.pitch} compact />
              </div>
            </div>
            {latestWord.exampleJp && (
              <div className="mt-2.5 pt-2 border-t border-[#F1F4F8] dark:border-[#222D3F] space-y-0.5">
                <p className="font-jp text-xs text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                  {latestWord.exampleJp}
                </p>
                {latestWord.exampleZh && (
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{latestWord.exampleZh}</p>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-1">
            <div className="text-sm font-medium text-[#1D2735] dark:text-[#F0F4FA]">{emptyPromptTitle}</div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">{emptyPromptDesc}</p>
          </div>
        )}
      </div>

      {/* Round Stats & Word Checklist */}
      <div className="rounded-xl bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#1D2735] dark:text-[#F0F4FA]">
            {statsTitle}（{progressDone} / {progressTotal}）
          </h3>
          {landmarkName && (
            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{landmarkName}</span>
          )}
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#E8ECF2] dark:bg-[#222E40] overflow-hidden">
          <div
            className="h-full bg-[#24477A] dark:bg-[#6D9BE0] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-4 gap-2 text-center font-mono-num">
          <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-2 px-1">
            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">进度</div>
            <div className="text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA]">{progressPct}%</div>
          </div>
          <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-2 px-1">
            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">正确率</div>
            <div className="text-sm font-bold text-[#1B7A58] dark:text-[#55CA9D]">
              {accuracyPct === undefined ? '—' : `${accuracyPct}%`}
            </div>
          </div>
          <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-2 px-1">
            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">最高连击</div>
            <div className="text-sm font-bold text-[#B45309] dark:text-[#F5B05A]">{maxCombo}</div>
          </div>
          <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] py-2 px-1">
            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">得分</div>
            <div className="text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA]">{score}</div>
          </div>
        </div>

        {entries.length > 0 && (
          <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-0.5">
            {entries.map((entry, idx) => {
              const revealed = entry.status !== 'pending';
              return (
                <button
                  key={`${entry.word.id}-${idx}`}
                  type="button"
                  disabled={!revealed}
                  onClick={() =>
                    revealed &&
                    speakJapanese(entry.word.kana, {
                      rate: settings.speechRate,
                      voiceName: settings.voiceName,
                    })
                  }
                  className={`rounded-lg px-2.5 py-2 border text-left transition-colors ${
                    entry.status === 'cleared'
                      ? 'bg-[#F8FAFC] dark:bg-[#1B2535] border-[#DCE2EA] dark:border-[#2C3A4F] cursor-pointer active:opacity-80'
                      : entry.status === 'missed'
                      ? 'bg-[#FCEEEC]/70 dark:bg-[#351B19]/70 border-[#F3C2BD] dark:border-[#6B2B25] cursor-pointer active:opacity-80'
                      : 'opacity-45 bg-[#F2F4F7] dark:bg-[#121926] border-transparent cursor-default'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-num text-[#64748B] dark:text-[#94A3B8]">
                    <span>{entry.meta ?? `#${idx + 1}`}</span>
                    <span
                      className={
                        entry.status === 'cleared'
                          ? 'text-[#1B7A58] dark:text-[#55CA9D]'
                          : entry.status === 'missed'
                          ? 'text-[#B83B30] dark:text-[#EC7A70]'
                          : ''
                      }
                    >
                      {entry.status === 'cleared' ? '已掌握' : entry.status === 'missed' ? '需巩固' : '未解锁'}
                    </span>
                  </div>
                  <div className="font-jp text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA] truncate mt-0.5">
                    {revealed ? entry.word.word : '？？？'}
                  </div>
                  <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    {revealed ? entry.word.meaning : '继续闯关解锁'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
