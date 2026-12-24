import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Flame,
  HardDrive,
  LayoutGrid,
  Monitor,
  Moon,
  RotateCcw,
  Shield,
  Snowflake,
  Sparkles,
  Sun,
  Swords,
  Type,
  Upload,
  Volume2,
} from 'lucide-react';
import { ALL_WORDS } from '../../data';
import type {
  ActiveGameLaunch,
  ColorSchemeMode,
  DailyStat,
  FontFamilyMode,
  FontSizeMode,
  KanjiDisplayMode,
  ReviewRating,
  SyncPayload,
  ThemeEffectMode,
  UserSettings,
  VocabWord,
} from '../../types';
import { getJapaneseVoices, isHighQualityVoice, speakJapanese, TTS_ENGINE_PRESETS } from '../../services/audio';
import { getDueWords, getTodayKey, isWordMastered } from '../../services/srs';
import { exportBackupJson, parseBackupJson, resolveThemeSettings } from '../../services/storage';
import { JapaneseWordDisplay, PWAInstallButton } from '../JapaneseUI';

interface Props {
  state: SyncPayload;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onReplaceState: (next: SyncPayload) => void;
  onManualRate: (word: VocabWord, rating: ReviewRating) => void;
  onLaunchGame: (launch: ActiveGameLaunch) => void;
  onResetAll: () => void;
}

export const SettingsWidgetsView: React.FC<Props> = ({
  state,
  onUpdateSettings,
  onReplaceState,
  onManualRate,
  onLaunchGame,
  onResetAll,
}) => {
  const { settings, progress, dailyStats, streakDays } = state;
  const { effect: themeEffect, scheme: colorScheme } = resolveThemeSettings(settings);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [widgetWordIdx, setWidgetWordIdx] = useState(0);
  const [backupMessage, setBackupMessage] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const load = () => setVoices(getJapaneseVoices());
    load();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', load);
      return () => window.speechSynthesis.removeEventListener?.('voiceschanged', load);
    }
  }, []);

  const dueWords = useMemo(() => getDueWords(ALL_WORDS, progress), [progress]);
  const widgetPool = dueWords.length > 0 ? dueWords : ALL_WORDS;
  const widgetWord = widgetPool[widgetWordIdx % widgetPool.length];
  const todayDone = (dailyStats[getTodayKey()] as DailyStat | undefined)?.reviewed ?? 0;
  const goalPct = Math.min(100, Math.round((todayDone / Math.max(1, settings.dailyGoal)) * 100));
  const masteredCount = useMemo(() => ALL_WORDS.filter((w) => isWordMastered(progress[w.id])).length, [progress]);

  // Mini 7-day bar trend for 2x2 widget
  const last7 = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - i));
      const key = getTodayKey(d);
      return dailyStats[key]?.reviewed ?? 0;
    });
  }, [dailyStats]);
  const max7 = Math.max(5, ...last7);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseBackupJson(String(reader.result ?? ''));
      if (parsed) {
        onReplaceState(parsed);
        setBackupMessage('已成功导入本地备份文件。');
      } else {
        setBackupMessage('备份文件格式不正确。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const launchQuick = (mode: 'spelling' | 'match' | 'boss', variant?: 'ninja' | 'bubble') => {
    onLaunchGame({
      mode,
      variant,
      title: dueWords.length >= 4 ? '小组件快捷复习' : '第 1 课快速挑战',
      words: (dueWords.length >= 4 ? dueWords : ALL_WORDS).slice(0, 16),
    });
  };

  return (
    <div className="space-y-8 animate-pop">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA]">小组件、偏好与本地备份</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            安装 PWA 可将快捷方式固定至桌面；所有功能完全本地离线可用，无需 API Key
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Desktop Widget Studio */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#1D2735] dark:text-[#F0F4FA]">桌面小组件实时工作卡（可交互）</h2>
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">随浅色 / 暗黑模式自动切换</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
          {/* 1x1 Widget */}
          <div className="md:col-span-3 rounded-2xl bg-[#1B365D] dark:bg-[#192842] text-white p-5 flex flex-col justify-between min-h-[172px]">
            <div className="flex items-center justify-between text-xs text-white/75">
              <span>1×1 打卡提醒</span>
              <Flame className="w-4 h-4 text-[#F6B26B]" />
            </div>
            <div>
              <div className="font-mono-num text-3xl font-bold">{streakDays} 天</div>
              <div className="mt-1 text-xs text-white/80">待复习 {dueWords.length} 词</div>
            </div>
            <button
              type="button"
              onClick={() => launchQuick('match')}
              className="mt-3 text-left text-xs font-medium text-[#A9CBEF] hover:text-white cursor-pointer"
            >
              立即复习 →
            </button>
          </div>

          {/* 2x1 Daily Word Widget */}
          <div className="md:col-span-5 rounded-2xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-5 flex flex-col justify-between min-h-[172px]">
            <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span>2×1 今日一词 · 第 {widgetWord.lesson} 课</span>
              <span className="font-mono-num">[{widgetWord.pitch}]</span>
            </div>
            <div className="flex items-center justify-between gap-3 my-2">
              <div className="min-w-0">
                <div className="text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA] truncate">
                  <JapaneseWordDisplay word={widgetWord} mode="furigana" />
                </div>
                <div className="text-sm text-[#475569] dark:text-[#B5C1D2] truncate mt-0.5">{widgetWord.meaning}</div>
              </div>
              <button
                type="button"
                onClick={() => speakJapanese(widgetWord.kana, { rate: settings.speechRate, voiceName: settings.voiceName })}
                className="w-11 h-11 rounded-full bg-[#EFF3F8] dark:bg-[#22324A] text-[#24477A] dark:text-[#8BB4EE] flex items-center justify-center shrink-0 cursor-pointer hover:opacity-85"
                aria-label="朗读小组件单词"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium pt-2 border-t border-[#EEF1F5] dark:border-[#233044]">
              <button
                type="button"
                onClick={() => {
                  onManualRate(widgetWord, 'good');
                  setWidgetWordIdx((i) => i + 1);
                }}
                className="text-[#1B7A58] dark:text-[#55CA9D] hover:underline cursor-pointer"
              >
                认识了
              </button>
              <button
                type="button"
                onClick={() => setWidgetWordIdx((i) => i + 1)}
                className="text-[#24477A] dark:text-[#8BB4EE] hover:underline cursor-pointer"
              >
                换一词
              </button>
            </div>
          </div>

          {/* 2x2 Dashboard Widget — all 4 active games */}
          <div className="md:col-span-4 rounded-2xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] p-5 flex flex-col justify-between min-h-[172px]">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#64748B] dark:text-[#94A3B8]">2×2 记忆仪表面板</div>
                <div className="font-mono-num text-lg font-bold text-[#1D2735] dark:text-[#F0F4FA] mt-0.5">
                  {todayDone} / {settings.dailyGoal} 词 ({goalPct}%)
                </div>
              </div>
              <div className="text-right font-mono-num text-xs text-[#1B7A58] dark:text-[#55CA9D]">
                掌握 {masteredCount}
              </div>
            </div>

            <div className="flex items-end gap-1.5 h-10 my-2">
              {last7.map((v, i) => (
                <div key={i} className="flex-1 bg-[#EEF1F5] dark:bg-[#1E293B] rounded-sm h-full flex items-end overflow-hidden">
                  <div className="w-full bg-[#24477A] dark:bg-[#6D9BE0]" style={{ height: `${Math.max(8, Math.round((v / max7) * 100))}%` }} />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-[#EEF1F5] dark:border-[#233044]">
              <button type="button" onClick={() => launchQuick('spelling', 'ninja')} className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-[#F2F5F9] dark:bg-[#1E293B] text-[11px] font-medium hover:text-[#24477A] dark:hover:text-[#8BB4EE] cursor-pointer">
                <Swords className="w-3 h-3" /> 切词忍者
              </button>
              <button type="button" onClick={() => launchQuick('spelling', 'bubble')} className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-[#F2F5F9] dark:bg-[#1E293B] text-[11px] font-medium hover:text-[#24477A] dark:hover:text-[#8BB4EE] cursor-pointer">
                <Type className="w-3 h-3" /> 气泡连线
              </button>
              <button type="button" onClick={() => launchQuick('match')} className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-[#F2F5F9] dark:bg-[#1E293B] text-[11px] font-medium hover:text-[#24477A] dark:hover:text-[#8BB4EE] cursor-pointer">
                <LayoutGrid className="w-3 h-3" /> 麻将
              </button>
              <button type="button" onClick={() => launchQuick('boss')} className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md bg-[#F2F5F9] dark:bg-[#1E293B] text-[11px] font-medium hover:text-[#24477A] dark:hover:text-[#8BB4EE] cursor-pointer">
                <Shield className="w-3 h-3" /> 2048
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Preferences & Local Backup Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Theme + Japanese + Audio */}
        <div className="lg:col-span-7 min-w-0 overflow-hidden rounded-xl bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-6 space-y-6">
          <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA]">外观与日语发音偏好</h2>

          {/* Two-Tier Theme Selector */}
          <div className="space-y-3.5">
            {/* Tier 1: Effect Theme */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">特色主题</span>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {themeEffect === 'christmas'
                    ? '彩灯 · 雪花飘落'
                    : themeEffect === 'sheep'
                    ? '红灯笼 · 金色祥云'
                    : '经典简约无装饰'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
                {(
                  [
                    { id: 'classic', label: '原版', Icon: LayoutGrid },
                    { id: 'christmas', label: '圣诞', Icon: Snowflake },
                    { id: 'sheep', label: '羊年', Icon: Sparkles },
                  ] as { id: ThemeEffectMode; label: string; Icon: React.FC<{ className?: string }> }[]
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateSettings({ themeEffect: id, colorScheme })}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      themeEffect === id
                        ? 'btn-primary-theme shadow-sm'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D2735] dark:hover:text-[#F0F4FA]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Tier 2: Color Scheme */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">明暗模式</span>
                <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {colorScheme === 'system'
                    ? '随系统自动切换'
                    : colorScheme === 'dark'
                    ? '深色护眼模式'
                    : '浅色清爽模式'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
                {(
                  [
                    { id: 'light', label: '浅色', Icon: Sun },
                    { id: 'dark', label: '暗黑', Icon: Moon },
                    { id: 'system', label: '跟随系统', Icon: Monitor },
                  ] as { id: ColorSchemeMode; label: string; Icon: React.FC<{ className?: string }> }[]
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateSettings({ themeEffect, colorScheme: id, theme: id })}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      colorScheme === id
                        ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm'
                        : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D2735] dark:hover:text-[#F0F4FA]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Font Family */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">字体选择</span>
            <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
              {(
                [
                  { id: 'system', label: '系统' },
                  { id: 'sans', label: '黑体' },
                  { id: 'rounded', label: '圆体' },
                  { id: 'serif', label: '宋体' },
                ] as { id: FontFamilyMode; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateSettings({ fontFamily: f.id })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    (settings.fontFamily ?? 'sans') === f.id
                      ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm'
                      : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Font Size */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">字体大小</span>
            <div className="inline-flex p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
              {(
                [
                  { id: 'sm', label: '小' },
                  { id: 'md', label: '标准' },
                  { id: 'lg', label: '大' },
                  { id: 'xl', label: '特大' },
                ] as { id: FontSizeMode; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onUpdateSettings({ fontSize: s.id })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    (settings.fontSize ?? 'md') === s.id
                      ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm'
                      : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Kanji Display */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">汉字显示方式</span>
            <div className="inline-flex p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231]">
              {(
                [
                  { id: 'furigana', label: '汉字+假名' },
                  { id: 'kanji', label: '纯汉字' },
                  { id: 'kana', label: '纯假名' },
                ] as { id: KanjiDisplayMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ kanjiDisplay: m.id })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    settings.kanjiDisplay === m.id ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Daily Goal */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">每日复习目标</span>
            <div className="flex items-center gap-2 font-mono-num">
              <input
                type="range"
                min={10}
                max={80}
                step={5}
                value={settings.dailyGoal}
                onChange={(e) => onUpdateSettings({ dailyGoal: Number(e.target.value) })}
                className="w-32 accent-[#24477A] dark:accent-[#6D9BE0]"
              />
              <span className="w-12 text-right text-sm font-semibold">{settings.dailyGoal} 词</span>
            </div>
          </div>

          {/* Speech Rate */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-[#334155] dark:text-[#CBD5E1]">默认朗读语速</span>
            <div className="inline-flex p-1 rounded-lg bg-[#E9EDF2] dark:bg-[#192231] font-mono-num">
              {[0.75, 1.0, 1.25].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateSettings({ speechRate: r })}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    settings.speechRate === r ? 'bg-white dark:bg-[#263449] text-[#1D2735] dark:text-[#F0F4FA] shadow-sm' : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>

          {/* Voice selector */}
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 min-w-0">
              <span className="text-sm text-[#334155] dark:text-[#CBD5E1] shrink-0">日语语音引擎</span>
              <div className="flex items-center gap-2 w-full sm:w-auto sm:max-w-[290px] min-w-0">
                <select
                  value={settings.voiceName === '__engine:child-native' ? '' : settings.voiceName}
                  onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
                  aria-label="选择日语语音引擎"
                  className="flex-1 min-w-0 w-full px-2.5 py-2 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-[#F8FAFC] dark:bg-[#111824] text-xs truncate"
                >
                  <optgroup label="自然人声引擎（推荐）">
                    {TTS_ENGINE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </optgroup>
                  {voices.length > 0 && (
                    <optgroup label="本机系统语音（已去重排序）">
                      {voices.map((v) => (
                        <option key={v.voiceURI || v.name} value={v.name}>
                          {isHighQualityVoice(v) ? '★ ' : ''}{v.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewStatus('loading');
                    speakJapanese('はじめまして、ことば道です。', {
                      rate: settings.speechRate,
                      voiceName: settings.voiceName,
                      onStart: () => setPreviewStatus('playing'),
                      onEnd: () => setPreviewStatus('idle'),
                    });
                  }}
                  className={`inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                    previewStatus !== 'idle'
                      ? 'border-[#24477A] dark:border-[#6D9BE0] bg-[#EFF3F8] dark:bg-[#22324A] text-[#24477A] dark:text-[#8BB4EE]'
                      : 'border-[#DCE2EA] dark:border-[#2C3A4F] hover:bg-[#EFF3F8] dark:hover:bg-[#223045]'
                  }`}
                >
                  <Volume2 className={`w-3.5 h-3.5 ${previewStatus === 'playing' ? 'animate-pulse' : ''}`} />
                  <span>
                    {previewStatus === 'loading' ? '准备中' : previewStatus === 'playing' ? '播放中' : '试听'}
                  </span>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              默认「软萌儿童音·葵风」参考葵的清亮温柔声线调校语速与音调；离线时自动切换为本机日语语音，全程无需 API Key。
            </p>
          </div>

          {/* Toggles */}
          <div className="space-y-3 pt-2 border-t border-[#EEF1F5] dark:border-[#233044]">
            {[
              { key: 'showRomaji' as const, label: '在卡片与词库显示罗马音' },
              { key: 'autoPlayAudio' as const, label: '翻卡或答题时自动播放发音' },
              { key: 'soundFxEnabled' as const, label: '开启游戏连击与答对音效' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-3 text-sm text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={settings[item.key]}
                  onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-[#24477A] dark:accent-[#6D9BE0]"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Pure Local Backup & Reset (no cloud/API key required) */}
        <div className="lg:col-span-5 min-w-0 overflow-hidden rounded-xl bg-white dark:bg-[#161E2B] theme-card-surface border border-[#E2E7EE] dark:border-[#263245] p-4 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="text-base font-semibold text-[#1D2735] dark:text-[#F0F4FA] inline-flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#24477A] dark:text-[#7DA8E8]" />
              <span>本地数据备份与恢复</span>
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              所有学习进度、错词记录、收藏和打卡天数均自动保存在当前设备的浏览器本地存储中，<strong>无需注册账号、无需服务器、无需任何 API Key</strong>。更换手机或电脑时，可导出 JSON 文件一键恢复。
            </p>

            <div className="rounded-lg bg-[#F5F7FA] dark:bg-[#111824] p-3.5 text-xs space-y-1.5 font-mono-num text-[#475569] dark:text-[#B5C1D2]">
              <div className="flex justify-between">
                <span>已记录词汇进度</span>
                <span className="font-semibold text-[#1D2735] dark:text-[#F0F4FA]">{Object.keys(progress).length} 词</span>
              </div>
              <div className="flex justify-between">
                <span>词库总词量（第 1–25 课）</span>
                <span className="font-semibold text-[#1D2735] dark:text-[#F0F4FA]">{ALL_WORDS.length} 词</span>
              </div>
              <div className="flex justify-between">
                <span>连续打卡天数</span>
                <span className="font-semibold text-[#1D2735] dark:text-[#F0F4FA]">{streakDays} 天</span>
              </div>
            </div>

            {backupMessage && (
              <p className="text-xs text-[#24477A] dark:text-[#8BB4EE] bg-[#EFF3F8] dark:bg-[#1D2B3F] px-3 py-2 rounded-lg">
                {backupMessage}
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-[#EEF1F5] dark:border-[#233044] space-y-2.5">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  exportBackupJson(state);
                  setBackupMessage('已导出 JSON 备份文件。');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg btn-primary-theme text-xs font-medium hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出备份</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-xs font-medium hover:bg-[#EFF3F8] dark:hover:bg-[#223045] cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>导入恢复</span>
              </button>
              <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
            </div>

            <div className="flex justify-end">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#B83B30] dark:text-[#EC7A70] hover:bg-[#FCEEEC] dark:hover:bg-[#351B19] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置本地进度</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onResetAll();
                      setConfirmReset(false);
                      setBackupMessage('已重置全部本地学习进度。');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#B83B30] text-white text-xs font-medium cursor-pointer"
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-xs cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
