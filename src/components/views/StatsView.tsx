import React, { useMemo, useState } from 'react';
import { ALL_WORDS, ERROR_TAG_LABELS } from '../../data';
import type { ActiveGameLaunch, DailyStat, ErrorTag, ErrorTagStats, GameMode, ModeStat, WordProgress } from '../../types';
import { EBBINGHAUS_STAGES, getMasteryCategory, getTodayKey } from '../../services/srs';

interface Props {
  progress: Record<string, WordProgress>;
  dailyStats: Record<string, DailyStat>;
  modeStats: Record<GameMode, ModeStat>;
  errorTagStats: Record<ErrorTag, ErrorTagStats>;
  dailyGoal: number;
  onLaunchGame: (launch: ActiveGameLaunch) => void;
}

const MODE_LABELS: Record<GameMode, string> = {
  spelling: '切词 / 气泡连线',
  match: '立体日语麻将',
  audio: '历史听力记录',
  boss: '词汇 2048',
};

export const StatsView: React.FC<Props> = ({
  progress,
  dailyStats,
  modeStats,
  errorTagStats,
  dailyGoal,
  onLaunchGame,
}) => {
  const [hoveredDay, setHoveredDay] = useState<DailyStat | null>(null);

  // Mastery donut breakdown
  const mastery = useMemo(() => {
    const counts = { new: 0, short: 0, mid: 0, mastered: 0 };
    for (const w of ALL_WORDS) {
      counts[getMasteryCategory(progress[w.id])] += 1;
    }
    return counts;
  }, [progress]);

  // Ebbinghaus stages count
  const stageCounts = useMemo(() => {
    const arr = EBBINGHAUS_STAGES.map(() => 0);
    for (const w of ALL_WORDS) {
      const s = progress[w.id]?.stage ?? 0;
      arr[s] = (arr[s] ?? 0) + 1;
    }
    return arr;
  }, [progress]);

  // Next 7-day forecast
  const forecast = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    return Array.from({ length: 7 }, (_, i) => {
      const from = i === 0 ? 0 : startOfToday + i * dayMs;
      const to = startOfToday + (i + 1) * dayMs;
      const due = Object.values(progress).filter((p) => p.stage > 0 && p.dueAt >= from && p.dueAt < to).length;
      const d = new Date(startOfToday + i * dayMs);
      const label = i === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()}`;
      return { label, due, plannedNew: Math.max(0, Math.min(dailyGoal, 10)) };
    });
  }, [progress, dailyGoal]);

  // 16-week heatmap (112 days)
  const heatmapDays = useMemo(() => {
    const today = new Date();
    const result: { date: string; stat: DailyStat }[] = [];
    for (let i = 111; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = getTodayKey(d);
      result.push({
        date: key,
        stat: dailyStats[key] ?? { date: key, newWords: 0, reviewed: 0, correct: 0, wrong: 0, studySeconds: 0 },
      });
    }
    return result;
  }, [dailyStats]);

  // Totals
  const totals = useMemo(() => {
    let reviewed = 0;
    let correct = 0;
    let wrong = 0;
    Object.values(dailyStats).forEach((s) => {
      reviewed += s.reviewed;
      correct += s.correct;
      wrong += s.wrong;
    });
    const acc = reviewed > 0 ? Math.round((correct / Math.max(1, correct + wrong)) * 100) : 0;
    return { reviewed, correct, wrong, acc };
  }, [dailyStats]);

  const maxForecast = Math.max(10, ...forecast.map((f) => f.due + f.plannedNew));

  // Mastery donut SVG math
  const totalWords = ALL_WORDS.length;
  const r = 56;
  const C = 2 * Math.PI * r;
  const segments = [
    { key: 'mastered', label: '长期掌握 (Lv.6+)', count: mastery.mastered, color: '#1B7A58' },
    { key: 'mid', label: '巩固中 (Lv.3–5)', count: mastery.mid, color: '#24477A' },
    { key: 'short', label: '短期记忆 (Lv.1–2)', count: mastery.short, color: '#D97706' },
    { key: 'new', label: '未学习', count: mastery.new, color: '#CBD5E1' },
  ];
  let offsetAccum = 0;

  const errorTagList = (Object.keys(ERROR_TAG_LABELS) as ErrorTag[]).map((tag) => {
    const st = errorTagStats[tag] ?? { wrong: 0, total: 0 };
    const rate = st.total > 0 ? Math.round((st.wrong / st.total) * 100) : 0;
    return { tag, label: ERROR_TAG_LABELS[tag], wrong: st.wrong, total: st.total, rate };
  });

  const drillByTag = (tag: ErrorTag) => {
    const words = ALL_WORDS.filter((w) => w.tags.includes(tag)).slice(0, 12);
    if (words.length >= 4) {
      const isKanaTag = tag === 'katakana' || tag === 'long' || tag === 'sokuon';
      onLaunchGame({
        mode: isKanaTag ? 'spelling' : 'match',
        variant: isKanaTag ? 'bubble' : undefined,
        title: `易错专练 · ${ERROR_TAG_LABELS[tag]}`,
        words,
        drillTag: tag,
      });
    }
  };

  return (
    <div className="space-y-6 animate-pop">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">学习统计与记忆分析</h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-0.5">
          累计复习 <span className="font-mono-num font-semibold text-[#1D2735] dark:text-[#F0F4FA]">{totals.reviewed}</span> 次 · 综合正确率{' '}
          <span className="font-mono-num font-semibold text-[#1B7A58] dark:text-[#55CA9D]">{totals.acc}%</span>
        </p>
      </div>

      {/* Top Row: Ebbinghaus Retention Curve + Mastery Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA]">艾宾浩斯记忆留存曲线</h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">虚线为未复习理论遗忘曲线，实线为按周期强化后的理想保持率</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-[#24477A] dark:bg-[#6D9BE0] inline-block" /> 周期强化
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t border-dashed border-[#B83B30] inline-block" /> 自然遗忘
              </span>
            </div>
          </div>

          <svg viewBox="0 0 600 220" className="w-full h-auto overflow-visible">
            {[0, 25, 50, 75, 100].map((pct) => {
              const y = 180 - pct * 1.5;
              return (
                <g key={pct}>
                  <line x1={42} x2={580} y1={y} y2={y} stroke="currentColor" className="text-[#E9EDF2] dark:text-[#232F42]" strokeWidth={1} />
                  <text x={34} y={y + 4} textAnchor="end" fontSize={10} className="fill-[#64748B] dark:fill-[#94A3B8] font-mono-num">
                    {pct}%
                  </text>
                </g>
              );
            })}
            {/* Theoretical natural decay */}
            <path
              d="M 42 30 Q 100 112 175 136 T 360 156 T 580 165"
              fill="none"
              stroke="#B83B30"
              strokeWidth={2}
              strokeDasharray="5 5"
              opacity={0.7}
            />
            {/* Reinforced Ebbinghaus retention sawtooth */}
            <path
              d="M 42 30 Q 68 78 96 90 L 96 34 Q 140 62 180 72 L 180 32 Q 250 54 310 60 L 310 30 Q 420 46 580 48"
              fill="none"
              stroke="currentColor"
              className="text-[#24477A] dark:text-[#6D9BE0]"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {[
              { x: 42, label: '即刻' },
              { x: 96, label: '5分' },
              { x: 180, label: '12时' },
              { x: 310, label: '2天' },
              { x: 445, label: '7天' },
              { x: 580, label: '30天' },
            ].map((p) => (
              <text key={p.label} x={p.x} y={204} textAnchor="middle" fontSize={10} className="fill-[#64748B] dark:fill-[#94A3B8]">
                {p.label}
              </text>
            ))}
          </svg>

          {/* Stage distribution bar */}
          <div className="mt-4 pt-4 border-t border-[#EEF1F5] dark:border-[#233044] grid grid-cols-3 sm:grid-cols-9 gap-2 text-center">
            {EBBINGHAUS_STAGES.map((st, idx) => (
              <div key={st.stage} className="font-mono-num">
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">{st.short}</div>
                <div className="text-sm font-bold text-[#1D2735] dark:text-[#F0F4FA] mt-0.5">{stageCounts[idx]}</div>
                <div className="text-[10px] text-[#94A3B8]">{st.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Mastery Ring */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6 flex flex-col justify-between">
          <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA]">词汇掌握分布</h2>
          <div className="my-4 flex items-center justify-center">
            <svg width={156} height={156} viewBox="0 0 156 156" className="-rotate-90">
              {segments.map((seg) => {
                const len = (seg.count / Math.max(1, totalWords)) * C;
                const el = (
                  <circle
                    key={seg.key}
                    cx={78}
                    cy={78}
                    r={r}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={18}
                    strokeDasharray={`${len} ${C - len}`}
                    strokeDashoffset={-offsetAccum}
                  />
                );
                offsetAccum += len;
                return el;
              })}
              <text
                x={78}
                y={74}
                textAnchor="middle"
                transform="rotate(90 78 78)"
                className="fill-[#1D2735] dark:fill-[#F0F4FA] font-mono-num font-bold"
                fontSize={22}
              >
                {Math.round(((mastery.short + mastery.mid + mastery.mastered) / totalWords) * 100)}%
              </text>
              <text
                x={78}
                y={94}
                textAnchor="middle"
                transform="rotate(90 78 78)"
                className="fill-[#64748B] dark:fill-[#94A3B8]"
                fontSize={11}
              >
                已接触
              </text>
            </svg>
          </div>
          <div className="space-y-2 text-xs">
            {segments.map((s) => (
              <div key={s.key} className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[#475569] dark:text-[#B5C1D2]">
                  <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
                <span className="font-mono-num font-semibold text-[#1D2735] dark:text-[#F0F4FA]">{s.count} 词</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Middle Row: 7-Day Forecast + 16-Week Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6">
          <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA] mb-1">未来 7 天复习预测</h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mb-5">深蓝为已安排到期词，浅灰为建议新词上限</p>
          <div className="flex items-end justify-between gap-2 h-40">
            {forecast.map((f) => {
              const dueH = Math.round((f.due / maxForecast) * 100);
              const newH = Math.round((f.plannedNew / maxForecast) * 100);
              return (
                <div key={f.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono-num text-[11px] text-[#475569] dark:text-[#B5C1D2]">{f.due}</span>
                  <div className="w-full max-w-[28px] flex flex-col justify-end rounded-t-md overflow-hidden bg-[#EEF2F6] dark:bg-[#1E293B]" style={{ height: '110px' }}>
                    <div className="w-full bg-[#CBD5E1] dark:bg-[#334155]" style={{ height: `${Math.min(100 - dueH, newH)}%` }} />
                    <div className="w-full bg-[#24477A] dark:bg-[#6D9BE0]" style={{ height: `${dueH}%` }} />
                  </div>
                  <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">{f.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA]">近 16 周学习热力图</h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {hoveredDay
                  ? `${hoveredDay.date} · 复习 ${hoveredDay.reviewed} 词 · 正确 ${hoveredDay.correct} 次`
                  : '悬停任意方格查看当日复习明细'}
              </p>
            </div>
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 overflow-x-auto pb-1">
            {heatmapDays.map(({ date, stat }) => {
              const n = stat.reviewed;
              const cls =
                n === 0
                  ? 'bg-[#EEF1F5] dark:bg-[#1E293B]'
                  : n < 8
                  ? 'bg-[#C4D7EF] dark:bg-[#233E63]'
                  : n < 18
                  ? 'bg-[#7EA5D9] dark:bg-[#3664A3]'
                  : n < 30
                  ? 'bg-[#3C6BAE] dark:bg-[#5285C9]'
                  : 'bg-[#1D3E6E] dark:bg-[#7FB0F0]';
              return (
                <button
                  key={date}
                  type="button"
                  onMouseEnter={() => setHoveredDay(stat)}
                  onFocus={() => setHoveredDay(stat)}
                  onClick={() => setHoveredDay(stat)}
                  className={`w-4 h-4 rounded-[3px] transition-transform hover:scale-125 cursor-pointer ${cls}`}
                  aria-label={`${date}: ${n} 词`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Game Mode Stats + Japanese Error Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6">
          <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA] mb-4">闯关模式能力对比</h2>
          <div className="space-y-4">
            {(['spelling', 'match', 'boss'] as GameMode[]).map((m) => {
              const st = modeStats[m];
              const total = st.correct + st.wrong;
              const acc = total > 0 ? Math.round((st.correct / total) * 100) : 0;
              const avgSec = st.played > 0 ? (st.totalResponseMs / st.played / 1000).toFixed(1) : '0.0';
              return (
                <div key={m}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#1D2735] dark:text-[#F0F4FA]">{MODE_LABELS[m]}</span>
                    <span className="font-mono-num text-[#64748B] dark:text-[#94A3B8]">
                      正确率 {acc}% · 均速 {avgSec}s · 连击 {st.bestCombo}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EEF1F5] dark:bg-[#1E293B] overflow-hidden">
                    <div
                      className="h-full bg-[#24477A] dark:bg-[#6D9BE0] transition-all duration-300"
                      style={{ width: `${acc}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-6">
          <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA] mb-1">日语易错维度拆解</h2>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mb-4">点击任意维度可立即开启针对性专练关卡</p>
          <div className="space-y-3">
            {errorTagList.map((item) => (
              <div key={item.tag} className="flex items-center gap-3">
                <div className="w-28 text-xs font-medium text-[#334155] dark:text-[#CBD5E1] truncate">{item.label}</div>
                <div className="flex-1 h-2 rounded-full bg-[#EEF1F5] dark:bg-[#1E293B] overflow-hidden">
                  <div
                    className={`h-full transition-all ${item.rate >= 40 ? 'bg-[#B83B30] dark:bg-[#EC7A70]' : item.rate > 0 ? 'bg-[#D97706] dark:bg-[#F5B05A]' : 'bg-[#CBD5E1] dark:bg-[#334155]'}`}
                    style={{ width: `${Math.max(item.total > 0 ? 4 : 0, item.rate)}%` }}
                  />
                </div>
                <div className="w-16 text-right font-mono-num text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {item.total > 0 ? `${item.rate}% 错` : '暂无'}
                </div>
                <button
                  type="button"
                  onClick={() => drillByTag(item.tag)}
                  className="text-xs font-medium text-[#24477A] dark:text-[#8BB4EE] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  专练
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
