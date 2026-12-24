import React, { useMemo, useState } from 'react';
import { LayoutGrid, Shield, Star, Swords, Type, Volume2 } from 'lucide-react';
import { ALL_WORDS, POS_COLOR_CLASS } from '../../data';
import type { ActiveGameLaunch, ReviewRating, UserSettings, VocabWord, WordProgress } from '../../types';
import { EBBINGHAUS_STAGES, formatRelativeInterval, getDueWords, isWordDue } from '../../services/srs';
import { speakJapanese } from '../../services/audio';
import { JapaneseWordDisplay, PitchAccentChart } from '../JapaneseUI';

interface Props {
  progress: Record<string, WordProgress>;
  settings: UserSettings;
  onManualRate: (word: VocabWord, rating: ReviewRating) => void;
  onToggleStar: (wordId: string) => void;
  onLaunchGame: (launch: ActiveGameLaunch) => void;
}

export const ReviewView: React.FC<Props> = ({
  progress,
  settings,
  onManualRate,
  onToggleStar,
  onLaunchGame,
}) => {
  const [filter, setFilter] = useState<'due' | 'upcoming' | 'starred'>('due');
  const [revealed, setRevealed] = useState(false);

  const lists = useMemo(() => {
    const due = getDueWords(ALL_WORDS, progress);
    const upcoming = ALL_WORDS.filter((w) => {
      const p = progress[w.id];
      return p && p.stage > 0 && !isWordDue(p);
    }).sort((a, b) => (progress[a.id]?.dueAt ?? 0) - (progress[b.id]?.dueAt ?? 0));
    const starred = ALL_WORDS.filter((w) => progress[w.id]?.starred || (progress[w.id]?.lapses ?? 0) > 0);
    return { due, upcoming, starred };
  }, [progress]);

  const activeList = lists[filter];
  const flashWord = activeList[0] ?? (filter === 'due' ? ALL_WORDS.find((w) => !progress[w.id]) : undefined);

  const handleRate = (rating: ReviewRating) => {
    if (!flashWord) return;
    onManualRate(flashWord, rating);
    setRevealed(false);
  };

  const launchQueue = (mode: 'spelling' | 'match' | 'boss', variant?: 'ninja' | 'bubble') => {
    const source = activeList.length >= 4 ? activeList.slice(0, 12) : ALL_WORDS.slice(0, 10);
    onLaunchGame({
      mode,
      variant,
      title: filter === 'due' ? '到期复习队列' : filter === 'starred' ? '重点与错词专练' : '巩固强化练习',
      words: source,
      isReviewQueue: true,
    });
  };

  return (
    <div className="space-y-6 animate-pop">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">艾宾浩斯复习中心</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            按遗忘曲线临界点自动调度单词，支持翻卡自评或直接导入游戏关巩固
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
          <button
            type="button"
            onClick={() => { setFilter('due'); setRevealed(false); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'due' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            今日到期 ({lists.due.length})
          </button>
          <button
            type="button"
            onClick={() => { setFilter('upcoming'); setRevealed(false); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'upcoming' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            待巩固 ({lists.upcoming.length})
          </button>
          <button
            type="button"
            onClick={() => { setFilter('starred'); setRevealed(false); }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'starred' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
            }`}
          >
            收藏 / 错词 ({lists.starred.length})
          </button>
        </div>
      </div>

      {/* Quick Game Import Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => launchQueue('spelling', 'ninja')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-xs font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Swords className="w-3.5 h-3.5" />
          <span>用切词忍者快刷</span>
        </button>
        <button
          type="button"
          onClick={() => launchQueue('spelling', 'bubble')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[#1D2735] dark:text-[#E8EEF6] text-xs font-medium hover:border-[#24477A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Type className="w-3.5 h-3.5" />
          <span>用气泡连线拼词</span>
        </button>
        <button
          type="button"
          onClick={() => launchQueue('match')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[#1D2735] dark:text-[#E8EEF6] text-xs font-medium hover:border-[#24477A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>用日语麻将快刷</span>
        </button>
        <button
          type="button"
          onClick={() => launchQueue('boss')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[#1D2735] dark:text-[#E8EEF6] text-xs font-medium hover:border-[#24477A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shield className="w-3.5 h-3.5" />
          <span>用词汇 2048 巩固</span>
        </button>
      </div>

      {/* Flashcard Stage */}
      {flashWord ? (
        <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6 sm:p-10 max-w-2xl mx-auto">
          <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8] mb-6">
            <span>
              第 {flashWord.lesson} 课 · <span className={POS_COLOR_CLASS[flashWord.pos] ?? ''}>{flashWord.pos}</span> ·{' '}
              {EBBINGHAUS_STAGES[progress[flashWord.id]?.stage ?? 0].short}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakJapanese(flashWord.kana, { rate: settings.speechRate, voiceName: settings.voiceName })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#223045] text-[#24477A] dark:text-[#8BB4EE] cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>朗读</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleStar(flashWord.id)}
                className="p-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer"
                aria-label="收藏单词"
              >
                <Star className={`w-4 h-4 ${progress[flashWord.id]?.starred ? 'text-[#D97706] fill-[#F59E0B]' : 'text-[#94A3B8]'}`} />
              </button>
            </div>
          </div>

          <div className="text-center py-4">
            <div className="text-4xl sm:text-5xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">
              <JapaneseWordDisplay word={flashWord} mode={revealed ? 'furigana' : settings.kanjiDisplay} />
            </div>
            {settings.showRomaji && revealed && (
              <div className="mt-2 font-mono-num text-sm text-[#64748B] dark:text-[#94A3B8]">{flashWord.romaji}</div>
            )}
          </div>

          {!revealed ? (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => {
                  setRevealed(true);
                  if (settings.autoPlayAudio) {
                    speakJapanese(flashWord.kana, { rate: settings.speechRate, voiceName: settings.voiceName });
                  }
                }}
                className="px-8 py-3 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-sm font-medium hover:opacity-90 cursor-pointer"
              >
                显示释义与声调
              </button>
            </div>
          ) : (
            <div className="mt-6 pt-6 border-t border-[#E2E7EE] dark:border-[#263245] animate-pop">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{flashWord.meaning}</div>
                  <p className="mt-2 font-jp text-sm text-[#334155] dark:text-[#CBD5E1]">{flashWord.exampleJp}</p>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{flashWord.exampleZh}</p>
                </div>
                <PitchAccentChart kana={flashWord.kana} pitch={flashWord.pitch} />
              </div>

              <div className="mt-7 grid grid-cols-4 gap-2.5">
                <button type="button" onClick={() => handleRate('again')} className="py-2.5 rounded-lg bg-[#FCEEEC] dark:bg-[#351B19] text-[#9A2E25] dark:text-[#F5A8A1] text-xs font-semibold hover:opacity-90 cursor-pointer">
                  忘记<div className="font-mono-num font-normal opacity-80 mt-0.5">5 分钟</div>
                </button>
                <button type="button" onClick={() => handleRate('hard')} className="py-2.5 rounded-lg bg-[#FEF6E7] dark:bg-[#302514] text-[#9A5B06] dark:text-[#F5C078] text-xs font-semibold hover:opacity-90 cursor-pointer">
                  模糊<div className="font-mono-num font-normal opacity-80 mt-0.5">巩固</div>
                </button>
                <button type="button" onClick={() => handleRate('good')} className="py-2.5 rounded-lg bg-[#EFF3F8] dark:bg-[#1E2E46] text-[#24477A] dark:text-[#93BDF2] text-xs font-semibold hover:opacity-90 cursor-pointer">
                  掌握<div className="font-mono-num font-normal opacity-80 mt-0.5">进阶</div>
                </button>
                <button type="button" onClick={() => handleRate('easy')} className="py-2.5 rounded-lg bg-[#E9F6F0] dark:bg-[#143026] text-[#145940] dark:text-[#8CE2BD] text-xs font-semibold hover:opacity-90 cursor-pointer">
                  秒记<div className="font-mono-num font-normal opacity-80 mt-0.5">跨级</div>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-10 text-center">
          <p className="text-base font-medium text-[#1D2735] dark:text-[#F0F4FA]">当前列表暂时为空</p>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">回到闯关地图继续学习新课，单词会自动排入艾宾浩斯队列。</p>
        </div>
      )}

      {/* Queue Preview Table */}
      <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-5">
        <h3 className="text-sm font-semibold text-[#1D2735] dark:text-[#F0F4FA] mb-3">
          队列预览（{activeList.length} 词）
        </h3>
        {activeList.length === 0 ? (
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] py-4 text-center">暂无对应单词</p>
        ) : (
          <div className="divide-y divide-[#EEF1F5] dark:divide-[#222D3F] max-h-80 overflow-y-auto">
            {activeList.slice(0, 40).map((w) => {
              const p = progress[w.id];
              return (
                <div key={w.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => speakJapanese(w.kana, { rate: settings.speechRate, voiceName: settings.voiceName })}
                      className="p-1.5 rounded-lg text-[#64748B] hover:text-[#24477A] dark:hover:text-[#7DA8E8] cursor-pointer shrink-0"
                      aria-label="播放发音"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-jp font-semibold text-[#1D2735] dark:text-[#F0F4FA] truncate">{w.word}</span>
                        <span className="font-jp text-xs text-[#64748B] dark:text-[#94A3B8] truncate">{w.kana}</span>
                        <span className="text-xs text-[#64748B] dark:text-[#94A3B8] hidden sm:inline">第{w.lesson}课</span>
                      </div>
                      <div className="text-xs text-[#475569] dark:text-[#B5C1D2] truncate">{w.meaning}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <div className="text-xs font-medium text-[#24477A] dark:text-[#8BB4EE]">
                      {EBBINGHAUS_STAGES[p?.stage ?? 0].short}
                    </div>
                    <div className={`text-[11px] ${p && isWordDue(p) ? 'text-[#B83B30] dark:text-[#EC7A70]' : 'text-[#64748B] dark:text-[#94A3B8]'}`}>
                      {p ? formatRelativeInterval(p.dueAt) : '未学习'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
