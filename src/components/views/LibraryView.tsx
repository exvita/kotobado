import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, CloudDownload, LayoutGrid, Map as MapIcon, Play, Search, Shield, Star, Swords, Type, Volume2 } from 'lucide-react';
import { ALL_LESSONS, ALL_WORDS, ERROR_TAG_LABELS, POS_COLOR_CLASS, WORDS_BY_LESSON } from '../../data';
import type { ActiveGameLaunch, GameMode, LessonClearRecord, PartOfSpeech, UserSettings, WordProgress } from '../../types';
import { speakJapanese } from '../../services/audio';
import { EBBINGHAUS_STAGES, getLessonProgressStats } from '../../services/srs';
import { JapaneseWordDisplay } from '../JapaneseUI';

interface Props {
  initialLesson: number | 'all';
  initialSection?: 'list' | 'roadmap';
  progress: Record<string, WordProgress>;
  lessonClears: Record<number, LessonClearRecord>;
  settings: UserSettings;
  onToggleStar: (wordId: string) => void;
  onCacheLessons: (lessons: number[]) => void;
  onLaunchGame: (launch: ActiveGameLaunch) => void;
}

const POS_FILTERS: ('all' | PartOfSpeech)[] = ['all', '名', '动Ⅰ', '动Ⅱ', '动Ⅲ', 'い形', 'な形', '副', '外来语', '寒暄语'];

const UNIT_RANGES = [
  { label: '第 1–5 课', min: 1, max: 5 },
  { label: '第 6–10 课', min: 6, max: 10 },
  { label: '第 11–15 课', min: 11, max: 15 },
  { label: '第 16–20 课', min: 16, max: 20 },
  { label: '第 21–25 课', min: 21, max: 25 },
];

export const LibraryView: React.FC<Props> = ({
  initialLesson,
  initialSection = 'list',
  progress,
  lessonClears,
  settings,
  onToggleStar,
  onCacheLessons,
  onLaunchGame,
}) => {
  const [section, setSection] = useState<'list' | 'roadmap'>(initialSection);
  const [lessonFilter, setLessonFilter] = useState<number | 'all'>(initialLesson);
  const [posFilter, setPosFilter] = useState<'all' | PartOfSpeech>('all');
  const [unitFilter, setUnitFilter] = useState<number | 'all'>('all');
  const [selectedRoadLesson, setSelectedRoadLesson] = useState<number>(initialLesson === 'all' ? 1 : initialLesson);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setLessonFilter(initialLesson);
    if (initialLesson !== 'all') setSelectedRoadLesson(initialLesson);
  }, [initialLesson]);

  const allCached = settings.cachedLessons.length >= 25;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_WORDS.filter((w) => {
      if (lessonFilter !== 'all' && w.lesson !== lessonFilter) return false;
      if (posFilter !== 'all' && w.pos !== posFilter) return false;
      if (!q) return true;
      return (
        w.word.toLowerCase().includes(q) ||
        w.kana.toLowerCase().includes(q) ||
        w.romaji.toLowerCase().includes(q) ||
        w.meaning.toLowerCase().includes(q)
      );
    });
  }, [lessonFilter, posFilter, query]);

  const visibleLessons = useMemo(() => {
    if (unitFilter === 'all') return ALL_LESSONS;
    const range = UNIT_RANGES[unitFilter];
    return ALL_LESSONS.filter((l) => l.lesson >= range.min && l.lesson <= range.max);
  }, [unitFilter]);

  const activeMeta = ALL_LESSONS.find((l) => l.lesson === selectedRoadLesson) ?? ALL_LESSONS[0];
  const activeWords = WORDS_BY_LESSON[selectedRoadLesson] ?? [];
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

  const toggleCacheAll = () => {
    if (allCached) {
      onCacheLessons([]);
    } else {
      onCacheLessons(ALL_LESSONS.map((l) => l.lesson));
    }
  };

  return (
    <div className="space-y-6 animate-pop">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">大家的日本语词库与路线图</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            初级 I 全部 25 课共 {ALL_WORDS.length} 词 · 离线已缓存 {settings.cachedLessons.length} / 25 课
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
            <button
              type="button"
              onClick={() => setSection('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                section === 'list' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>词条检索</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('roadmap')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                section === 'roadmap' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>25 课路线图</span>
            </button>
          </div>

          <button
            type="button"
            onClick={toggleCacheAll}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              allCached
                ? 'bg-[#E9F6F0] dark:bg-[#143026] border-[#B6DEC9] dark:border-[#245A45] text-[#145940] dark:text-[#8CE2BD]'
                : 'bg-[#24477A] dark:bg-[#6D9BE0] border-transparent text-white dark:text-[#0E131B]'
            }`}
          >
            {allCached ? <Check className="w-4 h-4" /> : <CloudDownload className="w-4 h-4" />}
            <span>{allCached ? '全部已离线可用' : '标记离线缓存全部'}</span>
          </button>
        </div>
      </div>

      {section === 'roadmap' ? (
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 space-y-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
              <button
                type="button"
                onClick={() => setUnitFilter('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  unitFilter === 'all' ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                全部
              </button>
              {UNIT_RANGES.map((u, idx) => (
                <button
                  key={u.label}
                  type="button"
                  onClick={() => setUnitFilter(idx)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    unitFilter === idx ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleLessons.map((meta) => {
                const lWords = WORDS_BY_LESSON[meta.lesson] ?? [];
                const st = getLessonProgressStats(lWords, progress);
                const clear = lessonClears[meta.lesson];
                const isSelected = meta.lesson === selectedRoadLesson;
                return (
                  <button
                    key={meta.lesson}
                    type="button"
                    onClick={() => setSelectedRoadLesson(meta.lesson)}
                    className={`text-left rounded-xl p-4 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFF3F8] dark:bg-[#1D2A3D] border-[#24477A] dark:border-[#6D9BE0]'
                        : 'bg-white dark:bg-[#161E2B] border-[#E2E7EE] dark:border-[#263245] hover:border-[#A8BBD4] dark:hover:border-[#3D5270]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono-num text-xs font-semibold text-[#24477A] dark:text-[#7DA8E8]">
                        第 {String(meta.lesson).padStart(2, '0')} 课
                      </span>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((n) => (
                          <Star
                            key={n}
                            className={`w-3.5 h-3.5 ${
                              clear && n <= clear.stars
                                ? 'text-[#D97706] fill-[#F59E0B] dark:text-[#F5B05A] dark:fill-[#F5B05A]'
                                : 'text-[#CBD5E1] dark:text-[#334155]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="font-jp text-sm font-semibold text-[#1D2735] dark:text-[#F0F4FA] truncate">
                      {meta.titleJp}
                    </div>
                    <div className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">{meta.topic}</div>
                    <div className="mt-3 h-1 w-full rounded-full bg-[#E5EAF0] dark:bg-[#233044] overflow-hidden">
                      <div
                        className={`h-full transition-all ${clear?.stars ? 'bg-[#1B7A58] dark:bg-[#4FC497]' : 'bg-[#24477A] dark:bg-[#6D9BE0]'}`}
                        style={{ width: `${st.pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono-num text-[#64748B] dark:text-[#94A3B8]">
                      <span>{st.learned}/{st.total} 词</span>
                      {st.due > 0 ? (
                        <span className="text-[#B83B30] dark:text-[#EC7A70] font-medium">待复习 {st.due}</span>
                      ) : clear?.stars ? (
                        <span className="text-[#1B7A58] dark:text-[#55CA9D]">修了</span>
                      ) : (
                        <span>{st.pct}%</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="xl:col-span-4 xl:sticky xl:top-20 rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-5">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8] mb-1.5">
              <span>当前选中课程</span>
              <span className="font-mono-num">共 {activeWords.length} 词</span>
            </div>
            <h3 className="text-lg font-bold text-[#1D2735] dark:text-[#F0F4FA]">{activeMeta.titleZh}</h3>
            <p className="font-jp text-sm text-[#24477A] dark:text-[#8BB4EE] mt-0.5">{activeMeta.titleJp}</p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1.5">核心句型：{activeMeta.grammarHint}</p>

            <div className="mt-4 py-2.5 border-y border-[#EEF1F5] dark:border-[#233044] grid grid-cols-3 gap-2 text-center font-mono-num">
              <div>
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">已学</div>
                <div className="text-base font-bold text-[#1D2735] dark:text-[#F0F4FA]">{activeStats.learned}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">掌握</div>
                <div className="text-base font-bold text-[#1B7A58] dark:text-[#55CA9D]">{activeStats.mastered}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">待复习</div>
                <div className={`text-base font-bold ${activeStats.due > 0 ? 'text-[#B83B30] dark:text-[#EC7A70]' : 'text-[#64748B]'}`}>{activeStats.due}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => launchLessonMode(selectedRoadLesson, 'spelling', 'ninja')} className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-xs font-medium cursor-pointer">
                <Swords className="w-3.5 h-3.5" /> 切词忍者
              </button>
              <button type="button" onClick={() => launchLessonMode(selectedRoadLesson, 'spelling', 'bubble')} className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-xs font-medium cursor-pointer">
                <Type className="w-3.5 h-3.5" /> 气泡连线
              </button>
              <button type="button" onClick={() => launchLessonMode(selectedRoadLesson, 'match')} className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-xs font-medium cursor-pointer">
                <LayoutGrid className="w-3.5 h-3.5" /> 日语麻将
              </button>
              <button type="button" onClick={() => launchLessonMode(selectedRoadLesson, 'boss')} className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-[#E5C5C1] dark:border-[#4F2D2A] bg-[#FCF4F3] dark:bg-[#281A19] text-[#9A2E25] dark:text-[#F39C94] text-xs font-medium cursor-pointer">
                <Shield className="w-3.5 h-3.5" /> 词汇 2048
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setLessonFilter(selectedRoadLesson);
                setSection('list');
              }}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium text-[#24477A] dark:text-[#8BB4EE] hover:bg-[#EFF3F8] dark:hover:bg-[#1E2E46] cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>浏览第 {selectedRoadLesson} 课全部 {activeWords.length} 个词条</span>
            </button>
          </aside>
        </section>
      ) : (
        <>
          {/* Filters Toolbar */}
          <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索汉字、假名、罗马音或中文释义..."
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-[#F8FAFC] dark:bg-[#111824] text-sm text-[#1D2735] dark:text-[#F0F4FA] focus:outline-none focus:ring-2 focus:ring-[#24477A] dark:focus:ring-[#6D9BE0]"
                />
              </div>
              <div className="md:col-span-3">
                <select
                  value={lessonFilter}
                  onChange={(e) => setLessonFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-[#F8FAFC] dark:bg-[#111824] text-sm text-[#1D2735] dark:text-[#F0F4FA] focus:outline-none focus:ring-2 focus:ring-[#24477A]"
                  aria-label="筛选课数"
                >
                  <option value="all">全部课数 (1–25课)</option>
                  {ALL_LESSONS.map((l) => (
                    <option key={l.lesson} value={l.lesson}>
                      第 {l.lesson} 课 · {l.topic}（{(WORDS_BY_LESSON[l.lesson] ?? []).length} 词）
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 flex items-center justify-end gap-2">
                {filtered.length >= 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchGame({
                        mode: 'spelling',
                        variant: 'ninja',
                        lesson: lessonFilter === 'all' ? undefined : lessonFilter,
                        title: lessonFilter === 'all' ? '筛选词表挑战' : `第 ${lessonFilter} 课挑战`,
                        words: filtered,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#24477A] dark:border-[#6D9BE0] text-[#24477A] dark:text-[#8BB4EE] text-xs font-medium hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    用筛选 {filtered.length} 词开玩切词
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {POS_FILTERS.map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosFilter(pos)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    posFilter === pos
                      ? 'bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B]'
                      : 'bg-[#F0F3F7] dark:bg-[#1E293B] text-[#475569] dark:text-[#B5C1D2] hover:text-[#1D2735] dark:hover:text-[#F0F4FA]'
                  }`}
                >
                  {pos === 'all' ? '全部词性' : pos}
                </button>
              ))}
            </div>
          </div>

          {/* Results List */}
          <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] overflow-hidden">
            <div className="px-5 py-3 border-b border-[#E2E7EE] dark:border-[#263245] flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span>共筛选出 <span className="font-mono-num font-semibold text-[#1D2735] dark:text-[#F0F4FA]">{filtered.length}</span> 个词条</span>
              <span>点击喇叭朗读 · 星标加入重点复习</span>
            </div>

            {filtered.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#64748B] dark:text-[#94A3B8]">未找到匹配的日语词条</div>
            ) : (
              <div className="divide-y divide-[#EEF1F5] dark:divide-[#222D3F] max-h-[600px] overflow-y-auto">
                {filtered.map((w) => {
                  const p = progress[w.id];
                  return (
                    <div key={w.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#F9FAFC] dark:hover:bg-[#1A2433] transition-colors">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => speakJapanese(w.kana, { rate: settings.speechRate, voiceName: settings.voiceName })}
                          className="mt-0.5 p-2 rounded-lg text-[#24477A] dark:text-[#8BB4EE] hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer shrink-0"
                          aria-label={`播放 ${w.kana}`}
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            <span className="text-lg font-semibold text-[#1D2735] dark:text-[#F0F4FA]">
                              <JapaneseWordDisplay word={w} mode={settings.kanjiDisplay} />
                            </span>
                            <span className="font-mono-num text-xs text-[#64748B] dark:text-[#94A3B8]">[{w.pitch}]</span>
                            {settings.showRomaji && (
                              <span className="font-mono-num text-xs text-[#64748B] dark:text-[#94A3B8]">{w.romaji}</span>
                            )}
                          </div>
                          <div className="text-sm text-[#334155] dark:text-[#CBD5E1] mt-0.5">{w.meaning}</div>
                          <div className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1 flex flex-wrap items-center gap-1.5">
                            <span>第{w.lesson}课</span>
                            <span aria-hidden="true">·</span>
                            <span className={POS_COLOR_CLASS[w.pos] ?? ''}>{w.pos}</span>
                            {w.tags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{w.tags.slice(0, 2).map((t) => ERROR_TAG_LABELS[t]).join(' / ')}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                        <span className="font-mono-num text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {EBBINGHAUS_STAGES[p?.stage ?? 0].short}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleStar(w.id)}
                          className="p-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer"
                          aria-label="收藏"
                        >
                          <Star className={`w-4 h-4 ${p?.starred ? 'text-[#D97706] fill-[#F59E0B]' : 'text-[#CBD5E1] dark:text-[#475569]'}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
