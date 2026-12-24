export type PartOfSpeech =
  | '名'
  | '动Ⅰ'
  | '动Ⅱ'
  | '动Ⅲ'
  | 'い形'
  | 'な形'
  | '副'
  | '外来语'
  | '寒暄语'
  | '疑问'
  | '连体'
  | '数词'
  | '接续';

export type ErrorTag =
  | 'long'     // 长音
  | 'sokuon'   // 促音
  | 'dakuten'  // 浊音/半浊音
  | 'youon'    // 拗音
  | 'katakana' // 片假名/外来语
  | 'verb'     // 动词分类
  | 'kanji';   // 汉字读音

export interface VocabWord {
  id: string;
  lesson: number;
  word: string;      // Display form (Kanji+kana or kana)
  kana: string;      // Reading in hiragana/katakana
  kanji?: string;    // Pure kanji form when meaningful for kanji-kana match
  romaji: string;
  pitch: number;     // Pitch accent kernel position (0 = heiban, 1 = atamadaka, etc.)
  pos: PartOfSpeech;
  meaning: string;
  exampleJp: string;
  exampleZh: string;
  tags: ErrorTag[];
}

export interface LessonMeta {
  lesson: number;
  titleJp: string;
  titleZh: string;
  topic: string;
  grammarHint: string;
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface WordProgress {
  wordId: string;
  stage: number;       // 0..8 Ebbinghaus stages
  ease: number;        // SM-2 ease factor (default 2.5)
  intervalMs: number;  // Current interval in milliseconds
  reps: number;        // Total successful consecutive reps
  lapses: number;      // Total times forgotten
  correctCount: number;
  wrongCount: number;
  avgResponseMs: number;
  dueAt: number;       // Timestamp when next review is due
  lastReviewedAt: number;
  updatedAt: number;   // Sync conflict resolution timestamp
  starred?: boolean;
}

export interface DailyStat {
  date: string;        // YYYY-MM-DD
  newWords: number;
  reviewed: number;
  correct: number;
  wrong: number;
  studySeconds: number;
}

export interface ModeStat {
  played: number;
  correct: number;
  wrong: number;
  totalResponseMs: number;
  bestCombo: number;
}

export interface LessonClearRecord {
  lesson: number;
  stars: number; // 0..3
  bestScore: number;
  bestCombo: number;
  clearedAt: number;
}

export interface ErrorTagStats {
  wrong: number;
  total: number;
}

export type GameMode = 'spelling' | 'match' | 'audio' | 'boss';

export type SpellingInputMode = 'tiles' | 'romaji';
export type MatchMode = 'jp-zh' | 'kanji-kana';
export type KanjiDisplayMode = 'furigana' | 'kanji' | 'kana';
export type ThemeMode = 'light' | 'dark' | 'system' | 'christmas' | 'sheep';
export type ThemeEffectMode = 'classic' | 'christmas' | 'sheep';
export type ColorSchemeMode = 'light' | 'dark' | 'system';
export type FontFamilyMode = 'system' | 'sans' | 'rounded' | 'serif';
export type FontSizeMode = 'sm' | 'md' | 'lg' | 'xl';

export interface UserSettings {
  theme: ThemeMode;
  themeEffect?: ThemeEffectMode;
  colorScheme?: ColorSchemeMode;
  fontFamily: FontFamilyMode;
  fontSize: FontSizeMode;
  dailyGoal: number;
  kanjiDisplay: KanjiDisplayMode;
  showRomaji: boolean;
  speechRate: number;        // 0.75 | 1.0 | 1.25
  voiceName: string;         // preferred ja-JP voice name
  autoPlayAudio: boolean;
  soundFxEnabled: boolean;
  spellingInputMode: SpellingInputMode;
  matchMode: MatchMode;
  cachedLessons: number[];   // offline bookmarked lessons
  apiBaseUrl: string;        // default './api' for Bluehost
  lastSyncAt: number;
}

export interface SyncPayload {
  progress: Record<string, WordProgress>;
  dailyStats: Record<string, DailyStat>;
  modeStats: Record<GameMode, ModeStat>;
  lessonClears: Record<number, LessonClearRecord>;
  errorTagStats: Record<ErrorTag, ErrorTagStats>;
  streakDays: number;
  lastActiveDate: string;
  settings: UserSettings;
}

export interface RoundWordResult {
  word: VocabWord;
  rating: ReviewRating;
  isCorrect: boolean;
  responseMs: number;
  usedHint: boolean;
  nextDueAt: number;
  nextStage: number;
}

export interface RoundSummary {
  mode: GameMode;
  lesson?: number;
  title: string;
  score: number;
  maxCombo: number;
  durationSec: number;
  correctCount: number;
  totalCount: number;
  stars: number;
  results: RoundWordResult[];
}

export interface ActiveGameLaunch {
  mode: GameMode;
  variant?: 'ninja' | 'bubble';
  lesson?: number;
  title: string;
  words: VocabWord[];
  isReviewQueue?: boolean;
  drillTag?: ErrorTag;
}

export type AppTab = 'map' | 'review' | 'library' | 'stats' | 'settings';
