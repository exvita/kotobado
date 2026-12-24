import type {
  DailyStat,
  ErrorTag,
  ErrorTagStats,
  GameMode,
  ModeStat,
  ReviewRating,
  SyncPayload,
  VocabWord,
  WordProgress,
} from '../types';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const EBBINGHAUS_STAGES: { stage: number; label: string; short: string; intervalMs: number }[] = [
  { stage: 0, label: '新词', short: 'Lv.0', intervalMs: 0 },
  { stage: 1, label: '5分钟', short: 'Lv.1', intervalMs: 5 * MINUTE },
  { stage: 2, label: '30分钟', short: 'Lv.2', intervalMs: 30 * MINUTE },
  { stage: 3, label: '12小时', short: 'Lv.3', intervalMs: 12 * HOUR },
  { stage: 4, label: '1天', short: 'Lv.4', intervalMs: 1 * DAY },
  { stage: 5, label: '2天', short: 'Lv.5', intervalMs: 2 * DAY },
  { stage: 6, label: '4天', short: 'Lv.6', intervalMs: 4 * DAY },
  { stage: 7, label: '7天', short: 'Lv.7', intervalMs: 7 * DAY },
  { stage: 8, label: '15天+', short: 'Lv.8', intervalMs: 15 * DAY },
];

export const MAX_STAGE = EBBINGHAUS_STAGES.length - 1;

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeRating(isCorrect: boolean, responseMs: number, usedHint: boolean, mode: GameMode): ReviewRating {
  if (!isCorrect) return 'again';
  if (usedHint) return 'hard';
  const easyThreshold = mode === 'spelling' ? 6500 : mode === 'match' ? 3200 : 4000;
  const goodThreshold = mode === 'spelling' ? 12000 : mode === 'match' ? 6500 : 8500;
  if (responseMs <= easyThreshold) return 'easy';
  if (responseMs <= goodThreshold) return 'good';
  return 'hard';
}

export function applyReview(
  prev: WordProgress | undefined,
  wordId: string,
  rating: ReviewRating,
  responseMs: number,
  now = Date.now()
): WordProgress {
  const base: WordProgress = prev ?? {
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
    updatedAt: 0,
    starred: false,
  };

  let stage = base.stage;
  let ease = base.ease;
  let reps = base.reps;
  let lapses = base.lapses;
  let correctCount = base.correctCount;
  let wrongCount = base.wrongCount;

  if (rating === 'again') {
    stage = Math.max(1, Math.min(stage, 2) - 1);
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
    reps = 0;
    lapses += 1;
    wrongCount += 1;
  } else if (rating === 'hard') {
    stage = Math.min(MAX_STAGE, Math.max(1, stage === 0 ? 1 : stage));
    ease = Math.max(1.3, Number((ease - 0.1).toFixed(2)));
    reps += 1;
    correctCount += 1;
  } else if (rating === 'good') {
    stage = Math.min(MAX_STAGE, stage + 1);
    reps += 1;
    correctCount += 1;
  } else {
    stage = Math.min(MAX_STAGE, stage + (stage <= 3 ? 2 : 1));
    ease = Math.min(3.2, Number((ease + 0.12).toFixed(2)));
    reps += 1;
    correctCount += 1;
  }

  let intervalMs = EBBINGHAUS_STAGES[stage].intervalMs;
  if (stage === MAX_STAGE && reps >= 3) {
    intervalMs = Math.round(intervalMs * Math.min(2.2, ease / 1.5));
  }

  const totalAttempts = base.correctCount + base.wrongCount;
  const avgResponseMs =
    totalAttempts > 0
      ? Math.round((base.avgResponseMs * totalAttempts + responseMs) / (totalAttempts + 1))
      : Math.round(responseMs);

  return {
    ...base,
    stage,
    ease,
    intervalMs,
    reps,
    lapses,
    correctCount,
    wrongCount,
    avgResponseMs,
    dueAt: now + intervalMs,
    lastReviewedAt: now,
    updatedAt: now,
  };
}

export function formatRelativeInterval(dueAt: number, now = Date.now()): string {
  const diff = dueAt - now;
  if (diff <= 0) return '现在到期';
  if (diff < 60 * MINUTE) return `${Math.max(1, Math.round(diff / MINUTE))} 分钟后`;
  if (diff < 24 * HOUR) return `${Math.round(diff / HOUR)} 小时后`;
  const days = Math.round(diff / DAY);
  if (days >= 30) return `${Math.round(days / 30)} 个月后`;
  return `${days} 天后`;
}

export function isWordDue(p: WordProgress | undefined, now = Date.now()): boolean {
  if (!p || p.stage === 0) return false;
  return p.dueAt <= now;
}

export function isWordMastered(p: WordProgress | undefined): boolean {
  return !!p && p.stage >= 6;
}

export function getMasteryCategory(p: WordProgress | undefined): 'new' | 'short' | 'mid' | 'mastered' {
  if (!p || p.stage === 0) return 'new';
  if (p.stage <= 2) return 'short';
  if (p.stage <= 5) return 'mid';
  return 'mastered';
}

export function getDueWords(words: VocabWord[], progress: Record<string, WordProgress>, now = Date.now()): VocabWord[] {
  return words
    .filter((w) => isWordDue(progress[w.id], now))
    .sort((a, b) => (progress[a.id]?.dueAt ?? 0) - (progress[b.id]?.dueAt ?? 0));
}

export function getLessonProgressStats(lessonWords: VocabWord[], progress: Record<string, WordProgress>, now = Date.now()) {
  let learned = 0;
  let mastered = 0;
  let due = 0;
  let stageSum = 0;
  for (const w of lessonWords) {
    const p = progress[w.id];
    if (p && p.stage > 0) {
      learned += 1;
      stageSum += p.stage;
      if (p.stage >= 6) mastered += 1;
      if (p.dueAt <= now) due += 1;
    }
  }
  const pct = lessonWords.length > 0 ? Math.round((stageSum / (lessonWords.length * MAX_STAGE)) * 100) : 0;
  return { total: lessonWords.length, learned, mastered, due, pct };
}

export function calculateStreak(lastActiveDate: string, prevStreak: number, today = getTodayKey()): number {
  if (lastActiveDate === today) return Math.max(1, prevStreak);
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yesterday = getTodayKey(d);
  if (lastActiveDate === yesterday) return prevStreak + 1;
  return 1;
}

export function emptyDailyStat(date: string): DailyStat {
  return { date, newWords: 0, reviewed: 0, correct: 0, wrong: 0, studySeconds: 0 };
}

export function emptyModeStats(): Record<GameMode, ModeStat> {
  return {
    spelling: { played: 0, correct: 0, wrong: 0, totalResponseMs: 0, bestCombo: 0 },
    match: { played: 0, correct: 0, wrong: 0, totalResponseMs: 0, bestCombo: 0 },
    audio: { played: 0, correct: 0, wrong: 0, totalResponseMs: 0, bestCombo: 0 },
    boss: { played: 0, correct: 0, wrong: 0, totalResponseMs: 0, bestCombo: 0 },
  };
}

export function emptyErrorTagStats(): Record<ErrorTag, ErrorTagStats> {
  return {
    long: { wrong: 0, total: 0 },
    sokuon: { wrong: 0, total: 0 },
    dakuten: { wrong: 0, total: 0 },
    youon: { wrong: 0, total: 0 },
    katakana: { wrong: 0, total: 0 },
    verb: { wrong: 0, total: 0 },
    kanji: { wrong: 0, total: 0 },
  };
}

// Merge remote and local sync payloads safely using per-word updatedAt
export function mergeSyncPayloads(local: SyncPayload, remote: SyncPayload): SyncPayload {
  const progress: Record<string, WordProgress> = { ...local.progress };
  for (const [id, rp] of Object.entries(remote.progress ?? {})) {
    const lp = progress[id];
    if (!lp || (rp.updatedAt ?? 0) > (lp.updatedAt ?? 0)) {
      progress[id] = rp;
    }
  }

  const dailyStats: Record<string, DailyStat> = { ...local.dailyStats };
  for (const [date, rd] of Object.entries(remote.dailyStats ?? {})) {
    const ld = dailyStats[date];
    if (!ld) {
      dailyStats[date] = rd;
    } else {
      dailyStats[date] = {
        date,
        newWords: Math.max(ld.newWords, rd.newWords),
        reviewed: Math.max(ld.reviewed, rd.reviewed),
        correct: Math.max(ld.correct, rd.correct),
        wrong: Math.max(ld.wrong, rd.wrong),
        studySeconds: Math.max(ld.studySeconds, rd.studySeconds),
      };
    }
  }

  const modeStats = emptyModeStats();
  (['spelling', 'match', 'audio', 'boss'] as GameMode[]).forEach((m) => {
    const lm = local.modeStats[m] ?? modeStats[m];
    const rm = remote.modeStats?.[m] ?? modeStats[m];
    modeStats[m] = {
      played: Math.max(lm.played, rm.played),
      correct: Math.max(lm.correct, rm.correct),
      wrong: Math.max(lm.wrong, rm.wrong),
      totalResponseMs: Math.max(lm.totalResponseMs, rm.totalResponseMs),
      bestCombo: Math.max(lm.bestCombo, rm.bestCombo),
    };
  });

  const lessonClears = { ...local.lessonClears };
  for (const [k, rc] of Object.entries(remote.lessonClears ?? {})) {
    const key = Number(k);
    const lc = lessonClears[key];
    if (!lc || rc.bestScore > lc.bestScore || rc.stars > lc.stars) {
      lessonClears[key] = rc;
    }
  }

  const errorTagStats = emptyErrorTagStats();
  (Object.keys(errorTagStats) as ErrorTag[]).forEach((tag) => {
    const lt = local.errorTagStats[tag] ?? { wrong: 0, total: 0 };
    const rt = remote.errorTagStats?.[tag] ?? { wrong: 0, total: 0 };
    errorTagStats[tag] = {
      wrong: Math.max(lt.wrong, rt.wrong),
      total: Math.max(lt.total, rt.total),
    };
  });

  return {
    progress,
    dailyStats,
    modeStats,
    lessonClears,
    errorTagStats,
    streakDays: Math.max(local.streakDays, remote.streakDays ?? 0),
    lastActiveDate: local.lastActiveDate >= (remote.lastActiveDate ?? '') ? local.lastActiveDate : remote.lastActiveDate,
    settings: { ...local.settings, lastSyncAt: Date.now() },
  };
}
