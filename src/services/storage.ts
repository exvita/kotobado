import type { ColorSchemeMode, SyncPayload, ThemeEffectMode, UserSettings } from '../types';
import { emptyErrorTagStats, emptyModeStats, getTodayKey, mergeSyncPayloads } from './srs';

const STORAGE_KEY = 'kotoba_minna_state_v1';
const DB_NAME = 'kotoba_minna_db';
const DB_STORE = 'state';

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'system',
  themeEffect: 'classic',
  colorScheme: 'system',
  fontFamily: 'sans',
  fontSize: 'md',
  dailyGoal: 20,
  kanjiDisplay: 'furigana',
  showRomaji: true,
  speechRate: 1.0,
  voiceName: '',
  autoPlayAudio: true,
  soundFxEnabled: true,
  spellingInputMode: 'tiles',
  matchMode: 'jp-zh',
  cachedLessons: [1, 2, 3, 4, 5],
  apiBaseUrl: './api',
  lastSyncAt: 0,
};

export function resolveThemeSettings(
  settings: Partial<UserSettings>
): { effect: ThemeEffectMode; scheme: ColorSchemeMode } {
  const validEffect =
    settings.themeEffect === 'classic' ||
    settings.themeEffect === 'christmas' ||
    settings.themeEffect === 'sheep';
  const validScheme =
    settings.colorScheme === 'light' ||
    settings.colorScheme === 'dark' ||
    settings.colorScheme === 'system';

  if (validEffect && validScheme) {
    return { effect: settings.themeEffect!, scheme: settings.colorScheme! };
  }

  // Backward compatibility migration from single-tier `settings.theme`
  const legacy = settings.theme ?? 'system';
  if (legacy === 'christmas') {
    return {
      effect: validEffect ? settings.themeEffect! : 'christmas',
      scheme: validScheme ? settings.colorScheme! : 'dark',
    };
  }
  if (legacy === 'sheep') {
    return {
      effect: validEffect ? settings.themeEffect! : 'sheep',
      scheme: validScheme ? settings.colorScheme! : 'light',
    };
  }
  return {
    effect: validEffect ? settings.themeEffect! : 'classic',
    scheme: validScheme ? settings.colorScheme! : legacy,
  };
}

export function createInitialState(): SyncPayload {
  return {
    progress: {},
    dailyStats: {},
    modeStats: emptyModeStats(),
    lessonClears: {},
    errorTagStats: emptyErrorTagStats(),
    streakDays: 0,
    lastActiveDate: '',
    settings: { ...DEFAULT_SETTINGS },
  };
}

// IndexedDB helper for offline durability
function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function loadStateSync(): SyncPayload {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<SyncPayload>;
    return {
      ...createInitialState(),
      ...parsed,
      modeStats: { ...emptyModeStats(), ...(parsed.modeStats ?? {}) },
      errorTagStats: { ...emptyErrorTagStats(), ...(parsed.errorTagStats ?? {}) },
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createInitialState();
  }
}

export async function loadStateAsync(): Promise<SyncPayload> {
  const local = loadStateSync();
  const db = await openDB();
  if (!db) return local;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readonly');
      const req = tx.objectStore(DB_STORE).get(STORAGE_KEY);
      req.onsuccess = () => {
        if (req.result) {
          const merged = mergeSyncPayloads(local, req.result as SyncPayload);
          merged.settings = local.settings;
          resolve(merged);
        } else {
          resolve(local);
        }
      };
      req.onerror = () => resolve(local);
    } catch {
      resolve(local);
    }
  });
}

export function saveState(state: SyncPayload): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage quota fallback
  }
  openDB().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(state, STORAGE_KEY);
    } catch {
      // ignore
    }
  });
}

export function exportBackupJson(state: SyncPayload): void {
  const blob = new Blob([JSON.stringify({ app: 'kotoba-minna-v1', exportedAt: new Date().toISOString(), data: state }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kotoba-minna-backup-${getTodayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJson(text: string): SyncPayload | null {
  try {
    const parsed = JSON.parse(text);
    const data = parsed?.data ?? parsed;
    if (!data || typeof data !== 'object') return null;
    if (!('progress' in data) && !('dailyStats' in data)) return null;
    return {
      ...createInitialState(),
      ...data,
      modeStats: { ...emptyModeStats(), ...(data.modeStats ?? {}) },
      errorTagStats: { ...emptyErrorTagStats(), ...(data.errorTagStats ?? {}) },
      settings: { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) },
    };
  } catch {
    return null;
  }
}

// Bluehost PHP/MySQL Cloud Sync API client (keeps auth Bearer token strictly in memory)
export interface CloudSession {
  token: string;
  email: string;
  displayName: string;
}

function normalizeBase(url: string): string {
  const trimmed = (url || './api').trim().replace(/\/+$/, '');
  if (!/^(\.\/|\/|https?:\/\/)/i.test(trimmed)) return './api';
  return trimmed;
}

export async function cloudAuthRequest(
  baseUrl: string,
  action: 'register' | 'login' | 'logout',
  payload: { email?: string; password?: string; displayName?: string },
  token?: string
): Promise<{ ok: boolean; session?: CloudSession; message: string }> {
  const base = normalizeBase(baseUrl);
  try {
    const res = await fetch(`${base}/auth.php?action=${action}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, message: '未检测到 Bluehost PHP 同步接口，当前继续以本地离线模式运行。' };
    }
    if (!res.ok || !json.ok) {
      return { ok: false, message: String(json.message ?? '账号验证失败') };
    }
    if (action === 'logout') return { ok: true, message: '已退出云端账号' };
    const user = json.user as { email: string; displayName: string } | undefined;
    return {
      ok: true,
      session: {
        token: String(json.token ?? ''),
        email: user?.email ?? payload.email ?? '',
        displayName: user?.displayName ?? payload.displayName ?? '',
      },
      message: String(json.message ?? '已连接云端'),
    };
  } catch {
    return { ok: false, message: '无法连接同步服务器，已保持本地离线保存。' };
  }
}

export async function cloudSyncNow(
  baseUrl: string,
  token: string,
  localState: SyncPayload
): Promise<{ ok: boolean; merged?: SyncPayload; message: string }> {
  const base = normalizeBase(baseUrl);
  try {
    const res = await fetch(`${base}/sync.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ state: localState }),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, message: '同步接口返回非 JSON 内容，请确认 Bluehost 已上传 api/ 并配置好 MySQL。' };
    }
    if (!res.ok || !json.ok) {
      return { ok: false, message: String(json.message ?? '云端同步失败') };
    }
    const remoteState = json.state as SyncPayload | undefined;
    const merged = remoteState ? mergeSyncPayloads(localState, remoteState) : { ...localState, settings: { ...localState.settings, lastSyncAt: Date.now() } };
    return { ok: true, merged, message: '已完成云端双向增量同步' };
  } catch {
    return { ok: false, message: '网络不可用或同步接口未部署，进度已安全保存在本地。' };
  }
}
