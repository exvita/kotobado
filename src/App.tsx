import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, BookOpen, Compass, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { ALL_WORDS, WORDS_BY_LESSON } from './data';
import type {
  ActiveGameLaunch,
  AppTab,
  GameMode,
  ReviewRating,
  RoundSummary,
  SyncPayload,
  UserSettings,
  VocabWord,
} from './types';
import {
  applyReview,
  calculateStreak,
  computeRating,
  emptyDailyStat,
  getDueWords,
  getTodayKey,
} from './services/srs';
import { createInitialState, loadStateAsync, loadStateSync, resolveThemeSettings, saveState } from './services/storage';
import { stopSpeaking } from './services/audio';
import { OfflineBanner } from './components/JapaneseUI';
import { ThemeDecorOverlay } from './components/ThemeDecorOverlay';
import { MapView } from './components/views/MapView';
import { ReviewView } from './components/views/ReviewView';
import { LibraryView } from './components/views/LibraryView';
import { StatsView } from './components/views/StatsView';
import { SettingsWidgetsView } from './components/views/SettingsWidgetsView';
import { WordNinjaGame } from './components/games/WordNinjaGame';
import { KanaBubbleGame } from './components/games/KanaBubbleGame';
import { MahjongGame } from './components/games/MahjongGame';
import { Game2048 } from './components/games/Game2048';
import { RoundSummaryView } from './components/games/RoundSummaryView';

const NAV_ITEMS: { id: AppTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'map', label: '闯关', Icon: Compass },
  { id: 'review', label: '复习', Icon: RotateCcw },
  { id: 'library', label: '词库', Icon: BookOpen },
  { id: 'stats', label: '统计', Icon: BarChart3 },
  { id: 'settings', label: '设置', Icon: SlidersHorizontal },
];

export default function App() {
  const [state, setState] = useState<SyncPayload>(() => loadStateSync());
  const [tab, setTab] = useState<AppTab>('map');
  const [libraryInitialLesson, setLibraryInitialLesson] = useState<number | 'all'>('all');
  const [libraryInitialSection, setLibraryInitialSection] = useState<'list' | 'roadmap'>('list');
  const [activeGame, setActiveGame] = useState<ActiveGameLaunch | null>(null);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [lastLaunch, setLastLaunch] = useState<ActiveGameLaunch | null>(null);

  // Hydrate IndexedDB copy asynchronously for stronger offline durability
  useEffect(() => {
    loadStateAsync().then((loaded) => setState(loaded));
  }, []);

  // Persist every state change locally
  useEffect(() => {
    saveState(state);
  }, [state]);

  const { effect: themeEffect, scheme: colorScheme } = useMemo(
    () => resolveThemeSettings(state.settings),
    [state.settings.theme, state.settings.themeEffect, state.settings.colorScheme]
  );

  // Sync two-tier theme (effect + light/dark/system), font family & font size preferences
  useEffect(() => {
    const fontFamily = state.settings.fontFamily ?? 'sans';
    const fontSize = state.settings.fontSize ?? 'md';
    localStorage.setItem('kotoba_theme_effect', themeEffect);
    localStorage.setItem('kotoba_color_scheme', colorScheme);
    localStorage.setItem('kotoba_font', fontFamily);
    localStorage.setItem('kotoba_fontsize', fontSize);

    const root = document.documentElement;
    root.setAttribute('data-effect', themeEffect);
    root.setAttribute('data-font', fontFamily);
    root.setAttribute('data-fontsize', fontSize);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = colorScheme === 'dark' || (colorScheme === 'system' && mq.matches);
      root.classList.toggle('dark', dark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        const bg =
          themeEffect === 'christmas'
            ? dark
              ? '#0D1F1A'
              : '#F2F7F4'
            : themeEffect === 'sheep'
            ? dark
              ? '#1E1110'
              : '#FCF4E6'
            : dark
            ? '#0E131B'
            : '#F6F7F9';
        metaTheme.setAttribute('content', bg);
      }
    };
    apply();
    if (colorScheme === 'system') {
      mq.addEventListener?.('change', apply);
      return () => mq.removeEventListener?.('change', apply);
    }
  }, [themeEffect, colorScheme, state.settings.fontFamily, state.settings.fontSize]);

  // Ensure every game/summary/tab starts cleanly scrolled to the top (fixes mobile 2048 offset)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeGame, summary, tab]);

  // Support PWA manifest shortcuts (#play-spelling, #play-bubble, #play-match, #play-2048)
  useEffect(() => {
    const handleHash = () => {
      const h = window.location.hash;
      if (
        h === '#play-spelling' ||
        h === '#play-bubble' ||
        h === '#play-match' ||
        h === '#play-2048' ||
        h === '#play-audio'
      ) {
        const mode: GameMode =
          h === '#play-match' ? 'match' : h === '#play-2048' ? 'boss' : 'spelling';
        const variant: 'ninja' | 'bubble' | undefined =
          h === '#play-bubble' ? 'bubble' : mode === 'spelling' ? 'ninja' : undefined;
        const due = getDueWords(ALL_WORDS, state.progress);
        const words = due.length >= 4 ? due.slice(0, 12) : WORDS_BY_LESSON[1].slice(0, 12);
        setActiveGame({ mode, variant, title: '快捷启动挑战', words });
        setSummary(null);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dueCount = useMemo(() => getDueWords(ALL_WORDS, state.progress).length, [state.progress]);
  const todayDone = state.dailyStats[getTodayKey()]?.reviewed ?? 0;

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const recordWordOutcome = useCallback(
    (word: VocabWord, isCorrect: boolean, responseMs: number, usedHint: boolean, mode: GameMode) => {
      const now = Date.now();
      const todayKey = getTodayKey();
      const rating = computeRating(isCorrect, responseMs, usedHint, mode);
      let nextDueAt = now;
      let nextStage = 1;

      setState((prev) => {
        const oldProg = prev.progress[word.id];
        const isNew = !oldProg || oldProg.stage === 0;
        const updatedProg = applyReview(oldProg, word.id, rating, responseMs, now);
        nextDueAt = updatedProg.dueAt;
        nextStage = updatedProg.stage;

        const oldDay = prev.dailyStats[todayKey] ?? emptyDailyStat(todayKey);
        const updatedDay = {
          ...oldDay,
          newWords: oldDay.newWords + (isNew ? 1 : 0),
          reviewed: oldDay.reviewed + 1,
          correct: oldDay.correct + (isCorrect ? 1 : 0),
          wrong: oldDay.wrong + (isCorrect ? 0 : 1),
          studySeconds: oldDay.studySeconds + Math.min(30, Math.max(1, Math.round(responseMs / 1000))),
        };

        const oldMode = prev.modeStats[mode];
        const updatedMode = {
          ...oldMode,
          played: oldMode.played + 1,
          correct: oldMode.correct + (isCorrect ? 1 : 0),
          wrong: oldMode.wrong + (isCorrect ? 0 : 1),
          totalResponseMs: oldMode.totalResponseMs + Math.min(30000, Math.max(200, responseMs)),
        };

        const updatedTags = { ...prev.errorTagStats };
        for (const tag of word.tags) {
          const t = updatedTags[tag] ?? { wrong: 0, total: 0 };
          updatedTags[tag] = {
            total: t.total + 1,
            wrong: t.wrong + (isCorrect ? 0 : 1),
          };
        }

        const nextStreak = calculateStreak(prev.lastActiveDate, prev.streakDays, todayKey);

        return {
          ...prev,
          progress: { ...prev.progress, [word.id]: updatedProg },
          dailyStats: { ...prev.dailyStats, [todayKey]: updatedDay },
          modeStats: { ...prev.modeStats, [mode]: updatedMode },
          errorTagStats: updatedTags,
          streakDays: nextStreak,
          lastActiveDate: todayKey,
        };
      });

      return { nextDueAt, nextStage };
    },
    []
  );

  const handleManualRate = useCallback((word: VocabWord, rating: ReviewRating) => {
    const now = Date.now();
    const todayKey = getTodayKey();
    const isCorrect = rating !== 'again';
    setState((prev) => {
      const oldProg = prev.progress[word.id];
      const isNew = !oldProg || oldProg.stage === 0;
      const updatedProg = applyReview(oldProg, word.id, rating, 3000, now);
      const oldDay = prev.dailyStats[todayKey] ?? emptyDailyStat(todayKey);
      return {
        ...prev,
        progress: { ...prev.progress, [word.id]: updatedProg },
        dailyStats: {
          ...prev.dailyStats,
          [todayKey]: {
            ...oldDay,
            newWords: oldDay.newWords + (isNew ? 1 : 0),
            reviewed: oldDay.reviewed + 1,
            correct: oldDay.correct + (isCorrect ? 1 : 0),
            wrong: oldDay.wrong + (isCorrect ? 0 : 1),
            studySeconds: oldDay.studySeconds + 5,
          },
        },
        streakDays: calculateStreak(prev.lastActiveDate, prev.streakDays, todayKey),
        lastActiveDate: todayKey,
      };
    });
  }, []);

  const handleToggleStar = useCallback((wordId: string) => {
    const now = Date.now();
    setState((prev) => {
      const cur = prev.progress[wordId] ?? {
        wordId,
        stage: 0,
        ease: 2.5,
        intervalMs: 0,
        reps: 0,
        lapses: 0,
        correctCount: 0,
        wrongCount: 0,
        avgResponseMs: 0,
        dueAt: 0,
        lastReviewedAt: 0,
        updatedAt: now,
        starred: false,
      };
      return {
        ...prev,
        progress: {
          ...prev.progress,
          [wordId]: { ...cur, starred: !cur.starred, updatedAt: now },
        },
      };
    });
  }, []);

  const launchGame = useCallback((launch: ActiveGameLaunch) => {
    stopSpeaking();
    setSummary(null);
    setLastLaunch(launch);
    setActiveGame(launch);
  }, []);

  const handleGameComplete = useCallback((roundSummary: RoundSummary) => {
    setActiveGame(null);
    setSummary(roundSummary);
    setState((prev) => {
      const modeStat = prev.modeStats[roundSummary.mode];
      const nextModeStats = {
        ...prev.modeStats,
        [roundSummary.mode]: {
          ...modeStat,
          bestCombo: Math.max(modeStat.bestCombo, roundSummary.maxCombo),
        },
      };
      const nextClears = { ...prev.lessonClears };
      if (roundSummary.lesson) {
        const existing = nextClears[roundSummary.lesson];
        if (
          !existing ||
          roundSummary.stars > existing.stars ||
          roundSummary.score > existing.bestScore
        ) {
          nextClears[roundSummary.lesson] = {
            lesson: roundSummary.lesson,
            stars: Math.max(existing?.stars ?? 0, roundSummary.stars),
            bestScore: Math.max(existing?.bestScore ?? 0, roundSummary.score),
            bestCombo: Math.max(existing?.bestCombo ?? 0, roundSummary.maxCombo),
            clearedAt: Date.now(),
          };
        }
      }
      return {
        ...prev,
        modeStats: nextModeStats,
        lessonClears: nextClears,
      };
    });
  }, []);

  const handleHeaderStatusClick = () => {
    setTab(dueCount > 0 ? 'review' : 'stats');
  };

  const exitGame = () => {
    stopSpeaking();
    setActiveGame(null);
    setSummary(null);
  };

  const isPlaying = !!activeGame || !!summary;

  return (
    <div className="relative min-h-[100dvh] flex flex-col theme-shell-bg text-[#1D2735] dark:text-[#E8EEF6] transition-colors duration-200">
      <ThemeDecorOverlay effect={themeEffect} />

      {/* Strict 3-Zone Top Bar */}
      {!isPlaying && (
        <header className="sticky top-0 z-30 pt-safe border-b theme-header-bg backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
            <button
              type="button"
              onClick={() => setTab('map')}
              className="font-jp text-lg font-bold tracking-tight text-[#1B365D] dark:text-[#E8EEF6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              ことば道
            </button>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
              {NAV_ITEMS.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                      active
                        ? 'text-[#24477A] dark:text-[#7DA8E8] border-[#24477A] dark:border-[#7DA8E8]'
                        : 'text-[#5A677A] dark:text-[#98A6BA] border-transparent hover:text-[#1D2735] dark:hover:text-[#F0F4FA]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={handleHeaderStatusClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white/80 dark:bg-[#161E2B]/80 text-xs font-medium font-mono-num text-[#334155] dark:text-[#CBD5E1] hover:border-[#24477A] dark:hover:border-[#7DA8E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {dueCount > 0 ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#B83B30] dark:bg-[#EC7A70]" />
                  <span>待复习 {dueCount}</span>
                </>
              ) : (
                <span>今日 {todayDone}/{state.settings.dailyGoal}</span>
              )}
            </button>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 w-full max-w-7xl mx-auto ${
          isPlaying
            ? 'px-2 sm:px-6 pt-safe pb-safe py-1 sm:py-3'
            : 'px-3.5 sm:px-6 py-4 sm:py-8 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-12'
        }`}
      >
        {activeGame ? (
          activeGame.mode === 'spelling' ? (
            activeGame.variant === 'ninja' ? (
              <WordNinjaGame
                title={activeGame.title}
                lesson={activeGame.lesson}
                words={activeGame.words}
                settings={state.settings}
                onRecordWord={recordWordOutcome}
                onComplete={handleGameComplete}
                onExit={exitGame}
              />
            ) : (
              <KanaBubbleGame
                title={activeGame.title}
                lesson={activeGame.lesson}
                words={activeGame.words}
                settings={state.settings}
                onRecordWord={recordWordOutcome}
                onComplete={handleGameComplete}
                onExit={exitGame}
              />
            )
          ) : activeGame.mode === 'match' ? (
            <MahjongGame
              title={activeGame.title}
              lesson={activeGame.lesson}
              words={activeGame.words}
              settings={state.settings}
              onRecordWord={recordWordOutcome}
              onComplete={handleGameComplete}
              onExit={exitGame}
            />
          ) : (
            <Game2048
              title={activeGame.title}
              lesson={activeGame.lesson}
              words={activeGame.words}
              settings={state.settings}
              onRecordWord={recordWordOutcome}
              onComplete={handleGameComplete}
              onExit={exitGame}
            />
          )
        ) : summary ? (
          <RoundSummaryView
            summary={summary}
            speechRate={state.settings.speechRate}
            voiceName={state.settings.voiceName}
            onReplay={() => lastLaunch && launchGame(lastLaunch)}
            onRetryWrong={() => {
              const wrongWords = summary.results.filter((r) => !r.isCorrect).map((r) => r.word);
              const unique = Array.from(new Map(wrongWords.map((w) => [w.id, w])).values());
              if (unique.length > 0) {
                launchGame({
                  mode: unique.length >= 2 ? 'spelling' : 'match',
                  variant: unique.length >= 2 ? 'ninja' : undefined,
                  title: '错词专练回炉',
                  words: unique,
                });
              }
            }}
            onNextLesson={
              summary.lesson && summary.lesson < 25
                ? () =>
                    launchGame({
                      mode: 'spelling',
                      variant: 'ninja',
                      lesson: summary.lesson! + 1,
                      title: `第 ${summary.lesson! + 1} 课`,
                      words: WORDS_BY_LESSON[summary.lesson! + 1] ?? [],
                    })
                : undefined
            }
            onBack={exitGame}
          />
        ) : tab === 'map' ? (
          <MapView
            progress={state.progress}
            dailyStats={state.dailyStats}
            lessonClears={state.lessonClears}
            streakDays={state.streakDays}
            dailyGoal={state.settings.dailyGoal}
            onLaunchGame={launchGame}
            onOpenRoadmap={() => {
              setLibraryInitialSection('roadmap');
              setTab('library');
            }}
            onSelectLessonLibrary={(lessonNum) => {
              setLibraryInitialLesson(lessonNum);
              setLibraryInitialSection('list');
              setTab('library');
            }}
          />
        ) : tab === 'review' ? (
          <ReviewView
            progress={state.progress}
            settings={state.settings}
            onManualRate={handleManualRate}
            onToggleStar={handleToggleStar}
            onLaunchGame={launchGame}
          />
        ) : tab === 'library' ? (
          <LibraryView
            initialLesson={libraryInitialLesson}
            initialSection={libraryInitialSection}
            progress={state.progress}
            lessonClears={state.lessonClears}
            settings={state.settings}
            onToggleStar={handleToggleStar}
            onCacheLessons={(lessons) => updateSettings({ cachedLessons: lessons })}
            onLaunchGame={launchGame}
          />
        ) : tab === 'stats' ? (
          <StatsView
            progress={state.progress}
            dailyStats={state.dailyStats}
            modeStats={state.modeStats}
            errorTagStats={state.errorTagStats}
            dailyGoal={state.settings.dailyGoal}
            onLaunchGame={launchGame}
          />
        ) : (
          <SettingsWidgetsView
            state={state}
            onUpdateSettings={updateSettings}
            onReplaceState={(next) => setState(next)}
            onManualRate={handleManualRate}
            onLaunchGame={launchGame}
            onResetAll={() => setState(createInitialState())}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      {!isPlaying && (
        <footer className="hidden md:block border-t border-[#E2E7EE] dark:border-[#1E2838] py-5 text-xs text-[#64748B] dark:text-[#94A3B8]">
          <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
            <span>ことば道 · みんなの日本語 初級 I（第 1–25 课 · 共 {ALL_WORDS.length} 词）</span>
            <span>全部进度本地离线保存 · 无需 API Key</span>
          </div>
        </footer>
      )}

      {/* Mobile Bottom Navigation (safe-area aware for iOS & Android) */}
      {!isPlaying && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 pb-safe border-t theme-nav-bg backdrop-blur-md">
          <div className="h-14 grid grid-cols-5">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer active:opacity-70 ${
                    active ? 'text-[#24477A] dark:text-[#7DA8E8]' : 'text-[#64748B] dark:text-[#94A3B8]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <OfflineBanner />
    </div>
  );
}
