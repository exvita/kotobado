import React from 'react';
import { ArrowRight, RotateCcw, Star, Volume2 } from 'lucide-react';
import type { RoundSummary } from '../../types';
import { formatRelativeInterval } from '../../services/srs';
import { speakJapanese } from '../../services/audio';

interface Props {
  summary: RoundSummary;
  speechRate: number;
  voiceName: string;
  onReplay: () => void;
  onRetryWrong: () => void;
  onNextLesson?: () => void;
  onBack: () => void;
}

export const RoundSummaryView: React.FC<Props> = ({
  summary,
  speechRate,
  voiceName,
  onReplay,
  onRetryWrong,
  onNextLesson,
  onBack,
}) => {
  const wrongWords = summary.results.filter((r) => !r.isCorrect);
  const accuracy = Math.round((summary.correctCount / Math.max(1, summary.results.length)) * 100);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 animate-pop">
      <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6 sm:p-8 shadow-sm">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-8 h-8 ${
                  n <= summary.stars
                    ? 'text-[#D97706] fill-[#F59E0B] dark:text-[#F5B05A] dark:fill-[#F5B05A]'
                    : 'text-[#CBD5E1] dark:text-[#334155]'
                }`}
              />
            ))}
          </div>
          {summary.mode === 'boss' && summary.lesson && summary.stars >= 1 && (
            <div className="inline-flex items-center justify-center px-3 py-1 mb-2 border border-[#B83B30] dark:border-[#EC7A70] rounded-md text-[#B83B30] dark:text-[#EC7A70] font-jp text-sm font-bold tracking-widest">
              第{summary.lesson}課 修了
            </div>
          )}
          <h2 className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{summary.title} · 结算</h2>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            所有单词的艾宾浩斯下次复习节点已自动更新
          </p>
        </div>

        {/* Summary KPI row */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-[#E2E7EE] dark:border-[#263245]">
          <div className="text-center">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">得分</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">{summary.score}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">正确率</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-[#1B7A58] dark:text-[#55CA9D]">{accuracy}%</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">最高连击</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-[#B45309] dark:text-[#F5B05A]">{summary.maxCombo}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">耗时</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-[#24477A] dark:text-[#7DA8E8]">{summary.durationSec}s</div>
          </div>
        </div>

        {/* Actions — positioned right below score KPIs so visible on the first screen */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-sm font-medium text-[#475569] dark:text-[#CBD5E1] hover:bg-[#EEF2F6] dark:hover:bg-[#233044] cursor-pointer whitespace-nowrap shrink-0"
          >
            返回闯关地图
          </button>
          <button
            type="button"
            onClick={onReplay}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#24477A] dark:border-[#6D9BE0] text-sm font-medium text-[#24477A] dark:text-[#8BB4EE] hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            <span>再挑战一次</span>
          </button>
          {wrongWords.length > 0 && (
            <button
              type="button"
              onClick={onRetryWrong}
              className="px-4 py-2.5 rounded-lg bg-[#B83B30] dark:bg-[#DC665C] text-white text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              专练错词 ({wrongWords.length})
            </button>
          )}
          {onNextLesson && summary.lesson && summary.lesson < 25 && (
            <button
              type="button"
              onClick={onNextLesson}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg btn-primary-theme text-sm font-medium hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>进入第 {summary.lesson + 1} 课</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Word-by-word Ebbinghaus outcome */}
        <div className="mt-6 pt-5 border-t border-[#E2E7EE] dark:border-[#263245]">
          <h3 className="text-sm font-semibold text-[#1D2735] dark:text-[#E8EEF6] mb-3">本次词汇复习安排</h3>
          <div className="divide-y divide-[#EEF1F5] dark:divide-[#222D3F] max-h-72 overflow-y-auto pr-1">
            {summary.results.map((r, i) => (
              <div key={`${r.word.id}-${i}`} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => speakJapanese(r.word.kana, { rate: speechRate, voiceName })}
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#24477A] dark:hover:text-[#7DA8E8] hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer shrink-0"
                    aria-label="播放发音"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-jp font-semibold text-[#1D2735] dark:text-[#F0F4FA] truncate">{r.word.word}</span>
                      <span className="font-jp text-xs text-[#64748B] dark:text-[#94A3B8] truncate">{r.word.kana}</span>
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">{r.word.meaning}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`text-xs font-medium ${r.isCorrect ? 'text-[#1B7A58] dark:text-[#55CA9D]' : 'text-[#B83B30] dark:text-[#EC7A70]'}`}>
                    {r.isCorrect ? `Lv.${r.nextStage}` : '需回炉'}
                  </div>
                  <div className="text-[11px] font-mono-num text-[#64748B] dark:text-[#94A3B8]">
                    {formatRelativeInterval(r.nextDueAt)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
