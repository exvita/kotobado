import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, LayoutGrid, Play, Shield, Swords, Type } from 'lucide-react';
import heroStudyImg from '../../assets/images/japanese_study_hero_1798086385809.jpg';
import { ALL_LESSONS, ALL_WORDS, WORDS_BY_LESSON } from '../../data';
import type { ActiveGameLaunch, DailyStat, GameMode, LessonClearRecord, WordProgress } from '../../types';
import { getDueWords, getLessonProgressStats, getTodayKey, isWordMastered } from '../../services/srs';

interface Props {
  progress: Record<string, WordProgress>;
  dailyStats: Record<string, DailyStat>;
  lessonClears: Record<number, LessonClearRecord>;
  streakDays: number;
  dailyGoal: number;
  onLaunchGame: (launch: ActiveGameLaunch) => void;
  onOpenRoadmap: () => void;
  onSelectLessonLibrary: (lesson: number) => void;
}

const GAME_CARDS: {
  id: string;
  mode: GameMode;
  variant?: 'ninja' | 'bubble';
  name: string;
  desc: string;
  badge: string;
  accentClass: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'ninja',
    mode: 'spelling',
    variant: 'ninja',
    name: '切词忍者',
    desc: '划屏连斩目标词牌，躲开炸弹，速度可调',
    badge: '极速推荐',
    accentClass: 'bg-[#EFF3F8] dark:bg-[#1E2E46] text-[#24477A] dark:text-[#8BB4EE]',
    Icon: Swords,
  },
  {
    id: 'bubble',
    mode: 'spelling',
    variant: 'bubble',
    name: '假名气泡连线',
    desc: '一笔划连相邻假名拼出完整单词',
    badge: '拼读巩固',
    accentClass: 'bg-[#FEF6E7] dark:bg-[#302514] text-[#B45309] dark:text-[#F5B05A]',
    Icon: Type,
  },
  {
    id: 'mahjong',
    mode: 'match',
    name: '立体日语麻将',
    desc: '开局算好有解牌局，配对带连线消除特效',
    badge: '经典双模',
    accentClass: 'bg-[#E9F6F0] dark:bg-[#143026] text-[#145940] dark:text-[#8CE2BD]',
    Icon: LayoutGrid,
  },
  {
    id: '2048',
    mode: 'boss',
    name: '词汇 2048',
    desc: '滑动合成词汇进化链，带下一步出牌小标',
    badge: '轻松上头',
    accentClass: 'bg-[#FCF4F3] dark:bg-[#2E1B1A] text-[#9A2E25] dark:text-[#F39C94]',
    Icon: Shield,
  },
];

export const MapView: React.FC<Props> = ({
  progress,
  dailyStats,
  lessonClears,
  streakDays,
  dailyGoal,
  onLaunchGame,
  onOpenRoadmap,
  onSelectLessonLibrary,
}) => {
  const [selectedLesson, setSelectedLesson] = useState<number>(1);

  const today = dailyStats[getTodayKey()];
  const todayDone = today?.reviewed ?? 0;
  const dueWords = useMemo(() => getDueWords(ALL_WORDS, progress), [progress]);
  const masteredCount = useMemo(
    () => ALL_WORDS.filter((w) => isWordMastered(progress[w.id])).length,
    [progress]
  );

  const activeMeta = ALL_LESSONS.find((l) => l.lesson === selectedLesson) ?? ALL_LESSONS[0];
  const activeWords = WORDS_BY_LESSON[selectedLesson] ?? [];
  const activeStats = getLessonProgressStats(activeWords, progress);

  const launchLessonMode = (lessonNum: number, mode: GameMode, variant?: 'ninja' | 'bubble') => {
    const words = WORDS_BY_LESSON[lessonNum] ?? [];
    const meta = ALL_LESSONS.find((l) => l.lesson === lessonNum);
    onLaunchGame({
      mode,
      variant,
      lesson: lessonNum,
      title: meta ? meta.titleZh : `第${lessonNum}课`,
      words,
    });
  };

  const launchDueReview = () => {
    const pool = dueWords.length >= 4 ? dueWords.slice(0, 16) : activeWords;
    onLaunchGame({
      mode: dueWords.length >= 4 ? 'boss' : 'spelling',
      variant: dueWords.length >= 4 ? undefined : 'ninja',
      lesson: dueWords.length >= 4 ? undefined : selectedLesson,
      title: dueWords.length > 0 ? '艾宾浩斯到期复习' : `${activeMeta.titleZh}快速热身`,
      words: pool,
      isReviewQueue: dueWords.length > 0,
    });
  };

  const goalPct = Math.min(100, Math.round((todayDone / Math.max(1, dailyGoal)) * 100));

  return (
    <div className="space-y-6 animate-pop">
      {/* Compact Hero Banner */}
      <section className="relative overflow-hidden rounded-xl border border-[#E2E7EE] dark:border-[#263245] bg-white dark:bg-[#161E2B]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#24477A] dark:text-[#7DA8E8] tracking-wide mb-1.5">
                みんなの日本語 初級 I · 全部 25 课 · 共 {ALL_WORDS.length} 词
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D2735] dark:text-[#F0F4FA] leading-tight [text-wrap:balance]">
                用艾宾浩斯节奏，轻松攻克日语词汇
              </h1>
              <p className="mt-2.5 text-sm text-[#475569] dark:text-[#B5C1D2] max-w-xl leading-relaxed">
                每课收录完整词汇与例句，随机搭配 20 大日本名景矢量背景。离线打开即玩，无需任何 API Key。
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={launchDueReview}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg btn-primary-theme text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{dueWords.length > 0 ? `复习到期词 (${dueWords.length})` : '开始闯关热身'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenRoadmap}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-[#1D2735] dark:text-[#E8EEF6] text-sm font-medium hover:bg-[#F1F4F8] dark:hover:bg-[#1F2B3D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>25 课路线图</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-5 relative min-h-[210px] bg-[#E8EEF5] dark:bg-[#101824]">
            <img
              src={heroStudyImg}
              alt="日语学习书桌静物"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-right opacity-95 dark:opacity-70"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-white via-white/25 to-transparent dark:from-[#161E2B] dark:via-[#161E2B]/30 dark:to-transparent" />
          </div>
        </div>
      </section>

      {/* Game Selector Section directly below Hero Intro */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-semibold text-[#1D2735] dark:text-[#F0F4FA]">
              选择游戏开局
            </h2>
            <select
              value={selectedLesson}
              onChange={(e) => setSelectedLesson(Number(e.target.value))}
              aria-label="选择课程"
              className="px-3 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-xs sm:text-sm font-medium text-[#1D2735] dark:text-[#F0F4FA] focus:outline-none focus:ring-2 focus:ring-[#24477A] dark:focus:ring-[#6D9BE0]"
            >
              {ALL_LESSONS.map((l) => {
                const count = (WORDS_BY_LESSON[l.lesson] ?? []).length;
                return (
                  <option key={l.lesson} value={l.lesson}>
                    第 {String(l.lesson).padStart(2, '0')} 课 · {l.topic}（{count} 词）
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono-num text-[#64748B] dark:text-[#94A3B8]">
              已学 {activeStats.learned}/{activeStats.total} · 掌握 {activeStats.mastered}
            </span>
            <button
              type="button"
              onClick={() => onSelectLessonLibrary(selectedLesson)}
              className="inline-flex items-center gap-1 text-[#24477A] dark:text-[#8BB4EE] font-medium hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>看本课词表</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {GAME_CARDS.map((g) => {
            const Icon = g.Icon;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => launchLessonMode(selectedLesson, g.mode, g.variant)}
                className="group text-left rounded-xl p-3 sm:p-5 bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] hover:border-[#24477A] dark:hover:border-[#6D9BE0] transition-all flex flex-col justify-between gap-2.5 sm:gap-3 cursor-pointer active:scale-[0.98]"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${g.accentClass}`}>
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] text-right leading-tight">
                    {g.badge}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-[#1D2735] dark:text-[#F0F4FA] leading-snug truncate">
                    {g.name}
                  </div>
                  <p className="mt-1 text-[11px] sm:text-xs text-[#64748B] dark:text-[#94A3B8] leading-snug line-clamp-2">
                    {g.desc}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg btn-primary-theme text-[11px] sm:text-xs font-medium group-hover:opacity-90 transition-opacity">
                  <span className="truncate">用第 {selectedLesson} 课开玩</span>
                  <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact 4-column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">今日目标进度</div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono-num">
            <span className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{todayDone}</span>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">/ {dailyGoal} 词 ({goalPct}%)</span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#E8ECF2] dark:bg-[#222E40] overflow-hidden">
            <div className="h-full bg-[#24477A] dark:bg-[#6D9BE0] transition-all duration-300" style={{ width: `${goalPct}%` }} />
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">艾宾浩斯待复习</div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono-num">
            <span className={`text-2xl font-bold ${dueWords.length > 0 ? 'text-[#B83B30] dark:text-[#EC7A70]' : 'text-[#1B7A58] dark:text-[#55CA9D]'}`}>
              {dueWords.length}
            </span>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">词</span>
          </div>
          <div className="mt-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            {dueWords.length > 0 ? '建议优先复习巩固' : '当前记忆防线稳固'}
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">连续打卡</div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono-num">
            <span className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{streakDays}</span>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">天</span>
          </div>
          <div className="mt-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">每日闯关强化记忆</div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-5">
          <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">已掌握词汇 (Lv.6+)</div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono-num">
            <span className="text-2xl font-bold text-[#1B7A58] dark:text-[#55CA9D]">{masteredCount}</span>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">/ {ALL_WORDS.length} 词</span>
          </div>
          <div className="mt-2.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            已通关 {Object.values(lessonClears).filter((c) => c.stars >= 1).length} / 25 课
          </div>
        </div>
      </section>
    </div>
  );
};
