// Multi-tier Natural Japanese TTS with fast timeouts, endpoint health caching & reliable iOS Safari fallback
// Plus Web Audio API synthesized game SFX

export const TTS_ENGINE_PRESETS = [
  { id: '', label: '软萌儿童音·葵风(推荐)' },
  { id: '__engine:youdao', label: '自然女声（有道）' },
  { id: '__engine:google', label: '清晰女声（Google）' },
  { id: '__engine:browser', label: '本机离线原声' },
] as const;

let audioCtx: AudioContext | null = null;
let sharedAudio: HTMLAudioElement | null = null;
let audioUnlocked = false;
let currentPlayToken = 0;

// Session-scoped health cache to prevent stalled/failing endpoints from causing lag or silence
type EndpointKey = 'php' | 'youdao' | 'google';
function readPhpCache(): boolean | null {
  try {
    const v = sessionStorage.getItem('kotoba_php_tts');
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}
function savePhpCache(ok: boolean): void {
  try {
    sessionStorage.setItem('kotoba_php_tts', ok ? '1' : '0');
  } catch {
    // ignore
  }
}
let phpTtsAvailable: boolean | null = typeof window !== 'undefined' ? readPhpCache() : null;
const endpointFailCount: Record<EndpointKey, number> = { php: 0, youdao: 0, google: 0 };
let lastWorkingEndpoint: EndpointKey | null = null;
const MAX_ENDPOINT_FAILS = 2;
const URL_TIMEOUT_MS = 950;
const PHP_TIMEOUT_MS = 600;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudio) {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', 'true');
    el.setAttribute('referrerpolicy', 'no-referrer');
    sharedAudio = el;
  }
  return sharedAudio;
}

// Unlock Web Audio, HTMLAudioElement & speechSynthesis voices on first iOS/Android gesture
if (typeof window !== 'undefined') {
  const unlock = () => {
    if (audioUnlocked) return;
    audioUnlocked = true;
    try {
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      getSharedAudio();
      if ('speechSynthesis' in window) {
        window.speechSynthesis.getVoices();
      }
    } catch {
      // ignore
    }
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('touchstart', unlock, { passive: true, once: true });
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
}

export function scoreJapaneseVoice(voice: SpeechSynthesisVoice): number {
  const n = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  let score = 0;
  if (voice.lang.toLowerCase() === 'ja-jp') score += 20;
  if (/natural|neural|online/.test(n)) score += 120;
  if (/siri|premium|enhanced/.test(n)) score += 95;
  if (/google/.test(n)) score += 75;
  if (/aoi|葵/.test(n)) score += 60;
  if (/nanami|keita|shiori|daichi|mayu|naoki|o-ren|otoya|kyoko/.test(n)) score += 45;
  if (/compact|espeak|pico|haruka desktop/.test(n)) score -= 35;
  if (!voice.localService) score += 15;
  return score;
}

export function isHighQualityVoice(voice: SpeechSynthesisVoice): boolean {
  return scoreJapaneseVoice(voice) >= 95;
}

export function getJapaneseVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const raw = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith('ja'));
  const sorted = [...raw].sort((a, b) => scoreJapaneseVoice(b) - scoreJapaneseVoice(a));
  // Deduplicate identical OS voice names (e.g. iOS lists both compact and enhanced "Kyoko"),
  // keeping the highest-scoring version of each voice.
  const seen = new Set<string>();
  const unique: SpeechSynthesisVoice[] = [];
  for (const voice of sorted) {
    const key = voice.name.trim().toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(voice);
    }
  }
  return unique;
}

function speakWithBrowser(
  text: string,
  rate: number,
  pitch: number,
  voiceName: string | undefined,
  token: number,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (token === currentPlayToken) onEnd?.();
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    if (synth.paused) {
      try {
        synth.resume();
      } catch {
        // ignore
      }
    }
    synth.cancel();

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    utter.rate = Math.max(0.65, Math.min(1.4, rate));
    utter.pitch = Math.max(0.5, Math.min(2.0, pitch));

    const jaVoices = getJapaneseVoices();
    if (voiceName && !voiceName.startsWith('__engine:')) {
      const matched = jaVoices.find((v) => v.name === voiceName);
      utter.voice = matched ?? jaVoices[0] ?? null;
    } else if (jaVoices.length > 0) {
      utter.voice = jaVoices[0];
    }

    utter.onstart = () => {
      if (token === currentPlayToken) onStart?.();
    };
    utter.onend = () => {
      if (token === currentPlayToken) onEnd?.();
    };
    utter.onerror = () => {
      if (token === currentPlayToken) onEnd?.();
    };

    synth.speak(utter);
    return true;
  } catch {
    if (token === currentPlayToken) onEnd?.();
    return false;
  }
}

interface UrlCandidate {
  key: EndpointKey;
  url: string;
}

function playUrlQueue(
  candidates: UrlCandidate[],
  playbackRate: number,
  preservePitch: boolean,
  token: number,
  onStart?: () => void,
  onEnd?: () => void,
  onAllFailed?: () => void
): void {
  const el = getSharedAudio();
  if (!el || candidates.length === 0) {
    onAllFailed?.();
    return;
  }

  let idx = 0;
  let activeTimer: number | null = null;

  const clearTimer = () => {
    if (activeTimer !== null) {
      window.clearTimeout(activeTimer);
      activeTimer = null;
    }
  };

  const tryNext = () => {
    clearTimer();
    if (token !== currentPlayToken) return;
    if (idx >= candidates.length) {
      onAllFailed?.();
      return;
    }

    const candidate = candidates[idx++];
    let settled = false;

    const handleFail = () => {
      if (settled || token !== currentPlayToken) return;
      settled = true;
      clearTimer();
      endpointFailCount[candidate.key] += 1;
      if (candidate.key === 'php') {
        phpTtsAvailable = false;
        savePhpCache(false);
      }
      if (lastWorkingEndpoint === candidate.key) {
        lastWorkingEndpoint = null;
      }
      try {
        el.pause();
      } catch {
        // ignore
      }
      tryNext();
    };

    // Fast timeout so stalled remote TTS never blocks playback on iOS Safari
    activeTimer = window.setTimeout(handleFail, candidate.key === 'php' ? PHP_TIMEOUT_MS : URL_TIMEOUT_MS);

    el.onplaying = () => {
      if (token !== currentPlayToken) {
        clearTimer();
        el.pause();
        return;
      }
      if (!settled) {
        settled = true;
        clearTimer();
        endpointFailCount[candidate.key] = 0;
        lastWorkingEndpoint = candidate.key;
        if (candidate.key === 'php') {
          phpTtsAvailable = true;
          savePhpCache(true);
        }
      }
      onStart?.();
    };
    el.onended = () => {
      clearTimer();
      if (token === currentPlayToken) onEnd?.();
    };
    el.onerror = handleFail;

    try {
      el.pause();
      el.src = candidate.url;
      el.playbackRate = Math.max(0.65, Math.min(1.5, playbackRate));
      const pitchEl = el as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      pitchEl.preservesPitch = preservePitch;
      pitchEl.webkitPreservesPitch = preservePitch;
      pitchEl.mozPreservesPitch = preservePitch;

      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(handleFail);
      }
    } catch {
      handleFail();
    }
  };

  tryNext();
}

export function stopSpeaking(): void {
  currentPlayToken += 1;
  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.onplaying = null;
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakJapanese(
  text: string,
  options?: { rate?: number; voiceName?: string; onStart?: () => void; onEnd?: () => void }
): boolean {
  const clean = text.trim();
  if (!clean) {
    options?.onEnd?.();
    return false;
  }

  stopSpeaking();
  const token = currentPlayToken;
  const rate = options?.rate ?? 1.0;
  // Treat legacy removed 'child-native' setting as default soft child voice
  const rawVoiceName = options?.voiceName ?? '';
  const voiceName = rawVoiceName === '__engine:child-native' ? '' : rawVoiceName;
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const isChildMode = voiceName === '';
  // Tuned toward a soft, clear, youthful Tokyo girl timbre (inspired by MOJi Aoi)
  const childPitch = 1.13;

  // Offline mode, explicit browser mode, or user-chosen system voice
  if (!isOnline || voiceName === '__engine:browser' || (voiceName !== '' && !voiceName.startsWith('__engine:'))) {
    return speakWithBrowser(
      clean,
      rate,
      isChildMode ? childPitch : 1.02,
      voiceName === '__engine:browser' ? undefined : voiceName,
      token,
      options?.onStart,
      options?.onEnd
    );
  }

  const encoded = encodeURIComponent(clean.slice(0, 80));
  const youdaoUrl = `https://dict.youdao.com/dictvoice?le=jap&audio=${encoded}`;
  const googleUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ja&q=${encoded}`;
  const isLocalHost =
    typeof window !== 'undefined' &&
    /^(localhost|127\.0\.0\.1|.*\.run\.app)$/i.test(window.location.hostname);

  const phpEngine =
    voiceName === '__engine:youdao' ? 'youdao' : voiceName === '__engine:google' ? 'google' : 'auto';
  const phpUrl = `./api/tts.php?engine=${phpEngine}&q=${encoded}`;

  const pool: UrlCandidate[] = [];
  // Only put PHP proxy first if it was already confirmed working on this host
  if (!isLocalHost && phpTtsAvailable === true && endpointFailCount.php < MAX_ENDPOINT_FAILS) {
    pool.push({ key: 'php', url: phpUrl });
  }
  const preferredOrder: UrlCandidate[] =
    voiceName === '__engine:google'
      ? [
          { key: 'google', url: googleUrl },
          { key: 'youdao', url: youdaoUrl },
        ]
      : [
          { key: 'youdao', url: youdaoUrl },
          { key: 'google', url: googleUrl },
        ];
  for (const item of preferredOrder) {
    if (endpointFailCount[item.key] < MAX_ENDPOINT_FAILS) {
      pool.push(item);
    }
  }

  // Put the last endpoint that actually succeeded first for snappy repeat playback
  if (lastWorkingEndpoint) {
    pool.sort((a, b) => (a.key === lastWorkingEndpoint ? -1 : b.key === lastWorkingEndpoint ? 1 : 0));
  }

  // If all remote endpoints repeatedly failed on this device/network, speak locally immediately with zero lag
  if (pool.length === 0) {
    return speakWithBrowser(
      clean,
      isChildMode ? rate * 0.96 : rate,
      isChildMode ? childPitch : 1.02,
      undefined,
      token,
      options?.onStart,
      options?.onEnd
    );
  }

  const mp3Rate = isChildMode
    ? rate < 0.9
      ? 0.92
      : rate > 1.15
      ? 1.16
      : 1.06
    : rate;
  const preservePitch = isChildMode && rate < 0.9 ? true : !isChildMode;

  playUrlQueue(
    pool,
    mp3Rate,
    preservePitch,
    token,
    options?.onStart,
    options?.onEnd,
    () => {
      if (token === currentPlayToken) {
        speakWithBrowser(
          clean,
          isChildMode ? rate * 0.96 : rate,
          isChildMode ? childPitch : 1.02,
          undefined,
          token,
          options?.onStart,
          options?.onEnd
        );
      }
    }
  );

  return true;
}

// Gentle Web Audio synthesized game sounds
function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(gainVal, ctx.currentTime + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + duration + 0.02);
  } catch {
    // ignore audio unlock errors
  }
}

export function playSfx(
  kind: 'click' | 'correct' | 'wrong' | 'match' | 'victory' | 'tick',
  enabled: boolean,
  combo = 1
): void {
  if (!enabled) return;
  const semitoneBoost = Math.min(combo - 1, 6);
  const ratio = Math.pow(2, semitoneBoost / 12);

  switch (kind) {
    case 'click':
      playTone(520, 0.055, 'triangle', 0.045);
      break;
    case 'tick':
      playTone(880, 0.04, 'sine', 0.03);
      break;
    case 'correct':
      playTone(523.25 * ratio, 0.12, 'triangle', 0.075, 0);
      playTone(659.25 * ratio, 0.18, 'triangle', 0.08, 0.075);
      break;
    case 'match':
      playTone(587.33 * ratio, 0.1, 'sine', 0.07, 0);
      playTone(783.99 * ratio, 0.16, 'sine', 0.075, 0.06);
      break;
    case 'wrong':
      playTone(230, 0.14, 'sawtooth', 0.045, 0);
      playTone(185, 0.18, 'sawtooth', 0.04, 0.08);
      break;
    case 'victory':
      playTone(523.25, 0.16, 'triangle', 0.08, 0);
      playTone(659.25, 0.16, 'triangle', 0.08, 0.09);
      playTone(783.99, 0.2, 'triangle', 0.085, 0.18);
      playTone(1046.5, 0.38, 'triangle', 0.09, 0.28);
      break;
  }
}
