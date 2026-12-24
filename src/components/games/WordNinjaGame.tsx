import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, Flame, Heart, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import type { RoundSummary, RoundWordResult, UserSettings, VocabWord } from '../../types';
import { POS_COLOR_CLASS } from '../../data';
import { playSfx, speakJapanese } from '../../services/audio';
import { computeRating } from '../../services/srs';
import { JAPAN_LANDMARKS, JapanLandmarkBackdrop, pickRandomLandmark } from './JapanLandmarkBackdrop';
import type { JapanLandmark } from './JapanLandmarkBackdrop';
import { GameLearningPanel } from './GameLearningPanel';
import type { GameWordEntry } from './GameLearningPanel';

const MAX_WORDS = 12;

type NinjaSpeed = 'slow' | 'normal' | 'fast';

const SPEED_CONFIG: Record<NinjaSpeed, { label: string; factor: number }> = {
  slow: { label: '慢', factor: 0.62 },
  normal: { label: '中', factor: 1.0 },
  fast: { label: '快', factor: 1.32 },
};

interface FlyingItem {
  id: string;
  kind: 'word' | 'bomb';
  word?: VocabWord;
  isTarget: boolean;
  x: number; // normalized 0..1 of canvas width
  y: number; // normalized 0..1 of canvas height
  vx: number;
  vy: number;
  radius: number; // normalized to min(w, h)
  rot: number;
  vrot: number;
  sliced: boolean;
}

interface HalfSlice {
  text: string;
  sub: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  isRight: boolean;
  side: -1 | 1;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function pickFreshQueue(words: VocabWord[], prevFirstId?: string): VocabWord[] {
  const limit = Math.min(MAX_WORDS, words.length);
  let next = shuffle(words).slice(0, limit);
  if (prevFirstId && next[0]?.id === prevFirstId && words.length > 1) {
    next = [...next.slice(1), next[0]];
  }
  return next;
}

function getNextLandmark(prev?: JapanLandmark): JapanLandmark {
  if (!prev || JAPAN_LANDMARKS.length <= 1) return pickRandomLandmark();
  const pool = JAPAN_LANDMARKS.filter((l) => l.id !== prev.id);
  return pool[Math.floor(Math.random() * pool.length)];
}

function distPointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

interface Props {
  title: string;
  lesson?: number;
  words: VocabWord[];
  settings: UserSettings;
  onRecordWord: (
    word: VocabWord,
    isCorrect: boolean,
    responseMs: number,
    usedHint: boolean,
    mode: 'spelling'
  ) => { nextDueAt: number; nextStage: number };
  onComplete: (summary: RoundSummary) => void;
  onExit: () => void;
}

export const WordNinjaGame: React.FC<Props> = ({
  title,
  lesson,
  words,
  settings,
  onRecordWord,
  onComplete,
  onExit,
}) => {
  const [queue, setQueue] = useState<VocabWord[]>(() => pickFreshQueue(words));
  const [landmark, setLandmark] = useState<JapanLandmark>(() => pickRandomLandmark());
  const [wordIdx, setWordIdx] = useState(0);
  const [hearts, setHearts] = useState(4);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [resultsState, setResultsState] = useState<RoundWordResult[]>([]);
  const [lastClearedWord, setLastClearedWord] = useState<VocabWord | null>(null);
  const [paused, setPaused] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [speed, setSpeed] = useState<NinjaSpeed>('normal');
  const [flash, setFlash] = useState<'none' | 'miss' | 'clear'>('none');

  const currentWord = queue[wordIdx];
  const queueRef = useRef(queue);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const itemsRef = useRef<FlyingItem[]>([]);
  const halvesRef = useRef<HalfSlice[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatsRef = useRef<FloatingText[]>([]);
  const trailRef = useRef<TrailPoint[]>([]);
  const pointerDownRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const wordIdxRef = useRef(0);
  const heartsRef = useRef(4);
  const scoreRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const wordMissedRef = useRef(false);
  const showHintRef = useRef(false);
  const pausedRef = useRef(false);
  const speedRef = useRef<NinjaSpeed>('normal');
  const finishedRef = useRef(false);
  const nextWaveAtRef = useRef(0);
  const wordStartRef = useRef(Date.now());
  const sessionStartRef = useRef(Date.now());
  const resultsRef = useRef<RoundWordResult[]>([]);
  const settingsRef = useRef(settings);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    showHintRef.current = showHint;
  }, [showHint]);

  const triggerFlash = useCallback((kind: 'miss' | 'clear', duration = 220) => {
    setFlash(kind);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash('none'), duration);
  }, []);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    playSfx('victory', settingsRef.current.soundFxEnabled);
    const finalResults = resultsRef.current;
    const correctCount = finalResults.filter((r) => r.isCorrect).length;
    const ratio = correctCount / Math.max(1, queueRef.current.length);
    onComplete({
      mode: 'spelling',
      lesson,
      title: `${title} · 切词忍者`,
      score: scoreRef.current,
      maxCombo: maxComboRef.current,
      durationSec: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
      correctCount,
      totalCount: queueRef.current.length,
      stars: ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : ratio >= 0.35 ? 1 : 0,
      results: finalResults,
    });
  }, [lesson, onComplete, title]);

  const emitBurst = useCallback((nx: number, ny: number, color: string, count = 16) => {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 0.25 + Math.random() * 0.48;
      particlesRef.current.push({
        x: nx,
        y: ny,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.1,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.24,
        color,
        size: 3.5 + Math.random() * 4.5,
      });
    }
  }, []);

  const spawnWave = useCallback(() => {
    const target = queueRef.current[wordIdxRef.current];
    if (!target) return;

    const alreadyHasTarget = itemsRef.current.some((it) => !it.sliced && it.isTarget);
    const decoysPool = shuffle(words.filter((w) => w.id !== target.id));
    const waveItems: Array<{ kind: 'word' | 'bomb'; word?: VocabWord; isTarget: boolean }> = [];

    if (!alreadyHasTarget) {
      waveItems.push({ kind: 'word', word: target, isTarget: true });
    }
    const desiredCount = Math.random() < 0.45 ? 3 : 2;
    let di = 0;
    while (waveItems.length < desiredCount && di < decoysPool.length) {
      waveItems.push({ kind: 'word', word: decoysPool[di++], isTarget: false });
    }
    // Occasional bomb for arcade thrill
    if (Math.random() < 0.28) {
      waveItems.push({ kind: 'bomb', isTarget: false });
    }

    const shuffledWave = shuffle(waveItems);
    const count = shuffledWave.length;

    shuffledWave.forEach((spec, i) => {
      const laneCenter = (i + 0.5) / count;
      const startX = Math.max(0.14, Math.min(0.86, laneCenter + (Math.random() - 0.5) * 0.12));
      const driftToCenter = (0.5 - startX) * (0.25 + Math.random() * 0.28);
      itemsRef.current.push({
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        kind: spec.kind,
        word: spec.word,
        isTarget: spec.isTarget,
        x: startX,
        y: 1.08 + i * 0.05,
        vx: driftToCenter,
        vy: -(1.12 + Math.random() * 0.22), // peaks cleanly around y=0.18..0.32
        radius: spec.kind === 'bomb' ? 0.068 : 0.098,
        rot: (Math.random() - 0.5) * 0.22,
        vrot: (Math.random() - 0.5) * 0.55,
        sliced: false,
      });
    });
  }, [words]);

  const handleSliceItem = useCallback(
    (item: FlyingItem) => {
      if (item.sliced || finishedRef.current) return;
      item.sliced = true;

      if (item.kind === 'bomb') {
        playSfx('wrong', settingsRef.current.soundFxEnabled);
        triggerFlash('miss', 280);
        emitBurst(item.x, item.y, '#B83B30', 22);
        floatsRef.current.push({
          text: '炸弹!',
          x: item.x,
          y: item.y,
          life: 0,
          maxLife: 0.75,
          color: '#EF4444',
        });
        comboRef.current = 0;
        wordMissedRef.current = true;
        setCombo(0);
        heartsRef.current = Math.max(0, heartsRef.current - 1);
        setHearts(heartsRef.current);
        if (heartsRef.current === 0) window.setTimeout(() => finishGame(), 360);
        return;
      }

      const w = item.word!;
      if (item.isTarget) {
        const responseMs = Date.now() - wordStartRef.current;
        const isClean = !wordMissedRef.current;
        const usedHint = showHintRef.current;
        const rating = computeRating(isClean, responseMs, usedHint, 'spelling');
        const { nextDueAt, nextStage } = onRecordWord(w, isClean, responseMs, usedHint, 'spelling');
        resultsRef.current = [
          ...resultsRef.current,
          { word: w, rating, isCorrect: isClean, responseMs, usedHint, nextDueAt, nextStage },
        ];
        setResultsState(resultsRef.current);

        comboRef.current += 1;
        if (comboRef.current > maxComboRef.current) maxComboRef.current = comboRef.current;
        const gained = 100 + comboRef.current * 15;
        scoreRef.current += gained;
        setCombo(comboRef.current);
        setMaxCombo(maxComboRef.current);
        setScore(scoreRef.current);
        setLastClearedWord(w);
        triggerFlash('clear', 220);

        playSfx('correct', settingsRef.current.soundFxEnabled, comboRef.current);
        speakJapanese(w.kana, {
          rate: settingsRef.current.speechRate,
          voiceName: settingsRef.current.voiceName,
        });

        emitBurst(item.x, item.y, '#1B7A58', 18);
        emitBurst(item.x, item.y, '#F5B05A', 10);
        floatsRef.current.push({
          text: comboRef.current >= 2 ? `连斩 ×${comboRef.current} +${gained}` : `+${gained}`,
          x: item.x,
          y: item.y - 0.05,
          life: 0,
          maxLife: 0.78,
          color: '#10B981',
        });

        // Two flying split plaque halves!
        for (const side of [-1, 1] as const) {
          halvesRef.current.push({
            text: w.word,
            sub: w.kana,
            x: item.x + side * 0.015,
            y: item.y,
            vx: side * (0.24 + Math.random() * 0.14),
            vy: -0.32 - Math.random() * 0.12,
            rot: item.rot,
            vrot: side * 2.2,
            life: 0,
            maxLife: 0.75,
            isRight: true,
            side,
          });
        }

        // Advance immediately to next word for super high learning throughput!
        if (wordIdxRef.current + 1 >= queueRef.current.length) {
          window.setTimeout(() => finishGame(), 520);
        } else {
          // Clear remaining target flags from screen & queue next wave swiftly
          itemsRef.current.forEach((it) => {
            it.isTarget = false;
          });
          wordIdxRef.current += 1;
          wordMissedRef.current = false;
          showHintRef.current = false;
          wordStartRef.current = Date.now();
          setWordIdx(wordIdxRef.current);
          setShowHint(false);
          nextWaveAtRef.current = performance.now() + 260;
        }
      } else {
        // Sliced wrong decoy word
        playSfx('wrong', settingsRef.current.soundFxEnabled);
        triggerFlash('miss', 220);
        emitBurst(item.x, item.y, '#B83B30', 12);
        floatsRef.current.push({
          text: `${w.meaning}`,
          x: item.x,
          y: item.y,
          life: 0,
          maxLife: 0.85,
          color: '#EF4444',
        });
        for (const side of [-1, 1] as const) {
          halvesRef.current.push({
            text: w.word,
            sub: w.meaning,
            x: item.x + side * 0.012,
            y: item.y,
            vx: side * 0.22,
            vy: -0.22,
            rot: item.rot,
            vrot: side * 1.9,
            life: 0,
            maxLife: 0.65,
            isRight: false,
            side,
          });
        }
        comboRef.current = 0;
        wordMissedRef.current = true;
        setCombo(0);
        heartsRef.current = Math.max(0, heartsRef.current - 1);
        setHearts(heartsRef.current);
        if (heartsRef.current === 0) window.setTimeout(() => finishGame(), 360);
      }
    },
    [emitBurst, finishGame, onRecordWord, triggerFlash]
  );

  const checkSliceSegment = useCallback(
    (x1: number, y1: number, x2: number, y2: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const minDim = Math.min(w, h);
      for (const item of itemsRef.current) {
        if (item.sliced) continue;
        const ix = item.x * w;
        const iy = item.y * h;
        const r = item.radius * minDim * 1.15; // generous mobile finger hitbox
        if (distPointToSegment(ix, iy, x1, y1, x2, y2) <= r) {
          handleSliceItem(item);
        }
      }
    },
    [handleSliceItem]
  );

  const toLocalPt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (pausedRef.current || finishedRef.current) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = toLocalPt(e.clientX, e.clientY);
    if (!pt) return;
    pointerDownRef.current = true;
    lastPointerRef.current = pt;
    trailRef.current.push({ x: pt.x, y: pt.y, t: performance.now() });
    // Also allow instant tap directly on any plaque
    checkSliceSegment(pt.x, pt.y, pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!pointerDownRef.current || pausedRef.current || finishedRef.current) return;
    const pt = toLocalPt(e.clientX, e.clientY);
    if (!pt) return;
    const prev = lastPointerRef.current ?? pt;
    trailRef.current.push({ x: pt.x, y: pt.y, t: performance.now() });
    checkSliceSegment(prev.x, prev.y, pt.x, pt.y);
    lastPointerRef.current = pt;
  };

  const handlePointerUp = () => {
    pointerDownRef.current = false;
    lastPointerRef.current = null;
  };

  // 60fps Canvas Loop
  useEffect(() => {
    let rafId = 0;
    let prevTime = performance.now();
    nextWaveAtRef.current = performance.now() + 200;

    const resize = () => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      const dtSec = Math.max(0, Math.min(0.05, (now - prevTime) / 1000));
      prevTime = now;
      const spdFactor = SPEED_CONFIG[speedRef.current].factor;
      const simDt = dtSec * spdFactor;

      if (!pausedRef.current && !finishedRef.current && heartsRef.current > 0) {
        const hasTarget = itemsRef.current.some((it) => !it.sliced && it.isTarget);
        if (now >= nextWaveAtRef.current && (!hasTarget || itemsRef.current.length < 2)) {
          spawnWave();
          nextWaveAtRef.current = now + Math.round(1100 / spdFactor);
        }

        const gravity = 1.02;
        const alive: FlyingItem[] = [];
        for (const it of itemsRef.current) {
          if (it.sliced) continue;
          it.x += it.vx * simDt;
          it.y += it.vy * simDt;
          it.vy += gravity * simDt;
          it.rot += it.vrot * simDt;
          // Bounce softly off side walls
          if (it.x < 0.1) { it.x = 0.1; it.vx = Math.abs(it.vx) * 0.8; }
          if (it.x > 0.9) { it.x = 0.9; it.vx = -Math.abs(it.vx) * 0.8; }
          if (it.y < 1.28) alive.push(it);
        }
        itemsRef.current = alive;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;
        const minDim = Math.min(w, h);
        const isDark = document.documentElement.classList.contains('dark');

        ctx.save();
        ctx.scale(dpr, dpr);

        // Transparent canvas so the random Japanese landmark vector art shines through
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = isDark ? 'rgba(10,16,28,0.16)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(0, 0, w, h);

        // Draw Flying Word Plaques & Detailed Bombs
        for (const it of itemsRef.current) {
          if (it.sliced) continue;
          const cx = it.x * w;
          const cy = it.y * h;
          const rad = Math.max(20, it.radius * minDim);

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(it.rot);

          ctx.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(27,54,93,0.22)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 5;

          if (it.kind === 'bomb') {
            // Subtle danger pulse ring
            const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(1, rad + 3 + pulse * 3), 0, Math.PI * 2);
            ctx.fillStyle = `rgba(239, 68, 68, ${0.14 + pulse * 0.14})`;
            ctx.fill();

            // Cast-iron metallic body gradient
            const bombGrad = ctx.createRadialGradient(-rad * 0.32, -rad * 0.34, rad * 0.08, 0, 0, rad);
            bombGrad.addColorStop(0, '#646873');
            bombGrad.addColorStop(0.35, '#2E2F36');
            bombGrad.addColorStop(0.85, '#17171B');
            bombGrad.addColorStop(1, '#0C0C0F');

            ctx.beginPath();
            ctx.arc(0, 0, rad, 0, Math.PI * 2);
            ctx.fillStyle = bombGrad;
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
            ctx.stroke();

            // Glossy curved specular highlight on upper-left
            ctx.save();
            ctx.rotate(-0.6);
            ctx.beginPath();
            ctx.ellipse(-rad * 0.18, -rad * 0.44, rad * 0.3, rad * 0.14, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
            ctx.fill();
            ctx.restore();

            // Brass collar / fuse neck at top
            const neckW = rad * 0.42;
            const neckH = rad * 0.24;
            const neckY = -rad - neckH * 0.55;
            const collarGrad = ctx.createLinearGradient(-neckW / 2, neckY, neckW / 2, neckY);
            collarGrad.addColorStop(0, '#78623A');
            collarGrad.addColorStop(0.45, '#D4B06A');
            collarGrad.addColorStop(1, '#5A4828');
            ctx.fillStyle = collarGrad;
            ctx.beginPath();
            ctx.roundRect(-neckW / 2, neckY, neckW, neckH, 3);
            ctx.fill();
            ctx.strokeStyle = '#3F3019';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            // Braided burning fuse curving up and right
            const fStartX = 0;
            const fStartY = neckY + 1;
            const fCtrlX = rad * 0.12;
            const fCtrlY = neckY - rad * 0.58;
            const fEndX = rad * 0.56;
            const fEndY = neckY - rad * 0.42;

            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(fStartX, fStartY);
            ctx.quadraticCurveTo(fCtrlX, fCtrlY, fEndX, fEndY);
            ctx.strokeStyle = '#7C5A34';
            ctx.lineWidth = Math.max(3, rad * 0.11);
            ctx.stroke();

            // Braided cord texture highlight
            ctx.beginPath();
            ctx.moveTo(fStartX, fStartY);
            ctx.quadraticCurveTo(fCtrlX, fCtrlY, fEndX, fEndY);
            ctx.strokeStyle = '#C9A472';
            ctx.lineWidth = Math.max(1.5, rad * 0.045);
            ctx.setLineDash([3, 3]);
            ctx.stroke();
            ctx.setLineDash([]);

            // Animated lit flame + sparks at fuse tip
            const flick = 0.78 + 0.35 * Math.sin(now * 0.032 + it.x * 10);
            const flameOuterR = Math.max(2, rad * 0.34 * flick);
            const sparkGlow = ctx.createRadialGradient(fEndX, fEndY, 0.5, fEndX, fEndY, flameOuterR * 1.4);
            sparkGlow.addColorStop(0, 'rgba(255, 251, 204, 0.95)');
            sparkGlow.addColorStop(0.35, 'rgba(251, 146, 60, 0.85)');
            sparkGlow.addColorStop(0.7, 'rgba(239, 68, 68, 0.35)');
            sparkGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.fillStyle = sparkGlow;
            ctx.beginPath();
            ctx.arc(fEndX, fEndY, flameOuterR * 1.4, 0, Math.PI * 2);
            ctx.fill();

            // Radiating flickering spark streaks
            for (let si = 0; si < 5; si++) {
              const ang = (si * Math.PI * 2) / 5 + now * 0.011;
              const len = Math.max(2, rad * (0.22 + 0.18 * Math.abs(Math.sin(now * 0.025 + si * 2.1))));
              const x1 = fEndX + Math.cos(ang) * rad * 0.08;
              const y1 = fEndY + Math.sin(ang) * rad * 0.08;
              const x2 = fEndX + Math.cos(ang) * (rad * 0.08 + len);
              const y2 = fEndY + Math.sin(ang) * (rad * 0.08 + len);
              ctx.strokeStyle = si % 2 === 0 ? '#FEF08A' : '#FB923C';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }

            // Crisp flame core dot
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(fEndX, fEndY, Math.max(1.5, rad * 0.1 * flick), 0, Math.PI * 2);
            ctx.fill();

            // Warning kanji 爆 with subtle crimson badge
            ctx.fillStyle = '#FEE2E2';
            ctx.font = `700 ${Math.max(14, Math.floor(rad * 0.68))}px "Noto Sans JP", system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('爆', 0, 2);
          } else {
            const word = it.word!;
            const highlightHint = it.isTarget && showHintRef.current;

            ctx.beginPath();
            ctx.arc(0, 0, rad, 0, Math.PI * 2);
            ctx.fillStyle = highlightHint
              ? '#E9F6F0'
              : isDark
              ? '#223047'
              : '#FFFFFF';
            ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.lineWidth = highlightHint ? 3 : 2;
            ctx.strokeStyle = highlightHint
              ? '#1B7A58'
              : isDark
              ? '#4B658D'
              : '#BFCBD9';
            ctx.stroke();

            const jpLen = Array.from(word.word).length;
            const jpSize = Math.max(
              11,
              Math.floor(rad * (jpLen <= 2 ? 0.54 : jpLen <= 4 ? 0.41 : 0.31))
            );
            ctx.fillStyle = highlightHint ? '#145940' : isDark ? '#F0F4FA' : '#1D2735';
            ctx.font = `700 ${jpSize}px "Noto Sans JP", system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(word.word, 0, word.word !== word.kana ? -jpSize * 0.28 : 0);

            if (word.word !== word.kana) {
              const kanaSize = Math.max(9, Math.floor(rad * 0.24));
              ctx.fillStyle = highlightHint ? '#1B7A58' : isDark ? '#9BB8E3' : '#52657E';
              ctx.font = `500 ${kanaSize}px "Noto Sans JP", system-ui, sans-serif`;
              ctx.fillText(word.kana, 0, jpSize * 0.62);
            }
          }
          ctx.restore();
        }

        // Draw Sliced Halves flying apart
        const nextHalves: HalfSlice[] = [];
        for (const hs of halvesRef.current) {
          hs.life += dtSec;
          if (hs.life < hs.maxLife) {
            hs.x += hs.vx * dtSec;
            hs.y += hs.vy * dtSec;
            hs.vy += 1.45 * dtSec;
            hs.rot += hs.vrot * dtSec;
            const op = Math.max(0, 1 - hs.life / hs.maxLife);
            const r = Math.max(20, 0.092 * minDim);

            ctx.save();
            ctx.globalAlpha = op;
            ctx.translate(hs.x * w, hs.y * h);
            ctx.rotate(hs.rot);
            ctx.beginPath();
            ctx.arc(0, 0, r, hs.side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5, hs.side === -1 ? Math.PI * 1.5 : Math.PI * 0.5);
            ctx.closePath();
            ctx.fillStyle = hs.isRight ? '#1B7A58' : '#B83B30';
            ctx.fill();
            ctx.restore();
            nextHalves.push(hs);
          }
        }
        halvesRef.current = nextHalves;

        // Draw Confetti Particles
        const nextParticles: Particle[] = [];
        for (const p of particlesRef.current) {
          p.life += dtSec;
          if (p.life < p.maxLife) {
            p.x += p.vx * dtSec;
            p.y += p.vy * dtSec;
            p.vy += 0.9 * dtSec;
            const op = Math.max(0, Math.min(1, 1 - p.life / p.maxLife));
            const pr = Math.max(0, p.size * (0.45 + op * 0.55));
            ctx.globalAlpha = op;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, pr, 0, Math.PI * 2);
            ctx.fill();
            nextParticles.push(p);
          }
        }
        ctx.globalAlpha = 1;
        particlesRef.current = nextParticles;

        // Draw Glowing Katana Swipe Trail
        const freshTrail = trailRef.current.filter((pt) => now - pt.t < 180);
        trailRef.current = freshTrail;
        if (freshTrail.length >= 2) {
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 1; i < freshTrail.length; i++) {
            const a = freshTrail[i - 1];
            const b = freshTrail[i];
            const life = Math.max(0, 1 - (now - b.t) / 180);
            ctx.strokeStyle = isDark ? `rgba(125,168,232,${life * 0.85})` : `rgba(36,71,122,${life * 0.72})`;
            ctx.lineWidth = Math.max(1.5, 9 * life);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Draw Floating Score Texts
        const nextFloats: FloatingText[] = [];
        for (const ft of floatsRef.current) {
          ft.life += dtSec;
          if (ft.life < ft.maxLife) {
            ft.y -= 0.16 * dtSec;
            const op = Math.max(0, 1 - ft.life / ft.maxLife);
            ctx.save();
            ctx.globalAlpha = op;
            ctx.font = '700 18px "Noto Sans SC", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, ft.x * w, ft.y * h);
            ctx.restore();
            nextFloats.push(ft);
          }
        }
        floatsRef.current = nextFloats;

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, [spawnWave]);

  if (!currentWord) return null;

  return (
    <div className="w-full max-w-4xl mx-auto animate-pop select-none">
      {/* HUD */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[#475569] dark:text-[#B5C1D2] cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>退出</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-mono-num whitespace-nowrap shrink-0">
          <span className="text-[#475569] dark:text-[#B5C1D2]">{wordIdx + 1}/{queue.length}</span>
          <span className="inline-flex items-center gap-0.5 text-[#B83B30] dark:text-[#EC7A70]">
            <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
            {hearts}
          </span>
          {combo >= 2 && (
            <span className="inline-flex items-center gap-0.5 text-[#B45309] dark:text-[#F5B05A] font-semibold">
              <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {combo}
            </span>
          )}
          <span className="font-bold text-[#1D2735] dark:text-[#F0F4FA]">{score}</span>
          <button
            type="button"
            onClick={() => {
              const fresh = pickFreshQueue(words, queueRef.current[0]?.id);
              queueRef.current = fresh;
              setQueue(fresh);
              setLandmark((prev) => getNextLandmark(prev));
              itemsRef.current = [];
              halvesRef.current = [];
              particlesRef.current = [];
              floatsRef.current = [];
              trailRef.current = [];
              wordIdxRef.current = 0;
              heartsRef.current = 4;
              scoreRef.current = 0;
              comboRef.current = 0;
              maxComboRef.current = 0;
              wordMissedRef.current = false;
              showHintRef.current = false;
              pausedRef.current = false;
              finishedRef.current = false;
              resultsRef.current = [];
              wordStartRef.current = Date.now();
              sessionStartRef.current = Date.now();
              nextWaveAtRef.current = performance.now() + 180;
              setWordIdx(0);
              setHearts(4);
              setScore(0);
              setCombo(0);
              setMaxCombo(0);
              setResultsState([]);
              setLastClearedWord(null);
              setPaused(false);
              setShowHint(false);
              setFlash('none');
              playSfx('click', settingsRef.current.soundFxEnabled);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-xs font-medium cursor-pointer active:scale-95"
            aria-label="随机重开"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>重开</span>
          </button>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="p-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] cursor-pointer"
            aria-label={paused ? '继续' : '暂停'}
          >
            {paused ? <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
        </div>
      </div>

      {/* Target Meaning Strip + Speed Selector */}
      <div className="rounded-xl bg-white dark:bg-[#161E2B] border border-[#E2E7EE] dark:border-[#263245] px-3 py-2 mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
            划开对应词牌 · 避开炸弹 · <span className={POS_COLOR_CLASS[currentWord.pos] ?? ''}>{currentWord.pos}</span>
          </div>
          <div className="text-lg sm:text-2xl font-bold text-[#1D2735] dark:text-[#F0F4FA] truncate">
            {currentWord.meaning}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex p-0.5 rounded-lg bg-[#EEF1F5] dark:bg-[#1E293B]" aria-label="速度调节">
            {(['slow', 'normal', 'fast'] as NinjaSpeed[]).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  speed === sp
                    ? 'bg-white dark:bg-[#2B3B54] text-[#24477A] dark:text-[#8BB4EE] shadow-sm'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                {SPEED_CONFIG[sp].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowHint(true)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] text-xs cursor-pointer active:scale-95"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">提示</span>
          </button>
          <button
            type="button"
            onClick={() =>
              speakJapanese(currentWord.kana, {
                rate: settings.speechRate,
                voiceName: settings.voiceName,
              })
            }
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#22324A] text-[#24477A] dark:text-[#8BB4EE] text-xs font-medium cursor-pointer active:scale-95"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">听音</span>
          </button>
        </div>
      </div>

      {/* Dojo Canvas Arena over Random Japan Landmark */}
      <div
        ref={wrapRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full mx-auto h-[calc(100dvh-200px)] min-h-[340px] max-h-[520px] rounded-2xl border-2 overflow-hidden touch-none cursor-crosshair transition-colors ${
          flash === 'miss'
            ? 'border-[#B83B30] animate-shake'
            : flash === 'clear'
            ? 'border-[#1B7A58] dark:border-[#4FC497]'
            : 'border-[#CBD5E1] dark:border-[#2C3B52]'
        }`}
      >
        <JapanLandmarkBackdrop className="absolute inset-0 z-0" landmark={landmark} showCaption={false} />
        <canvas ref={canvasRef} className="relative z-10 block w-full h-full" />

        {paused && (
          <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-3 z-20">
            <div className="text-white text-xl font-bold">已暂停</div>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="px-6 py-2.5 rounded-lg bg-[#6D9BE0] text-[#0E131B] text-sm font-semibold cursor-pointer"
            >
              继续斩词
            </button>
          </div>
        )}
      </div>

      <p className="mt-2 text-center text-[11px] sm:text-xs text-[#64748B] dark:text-[#94A3B8]">
        手指划过或直接点按正确日语词牌 · 避开点燃引线的炸弹
      </p>

      {/* Unified Pronunciation Card + Round Stats Panel */}
      <GameLearningPanel
        cardTitle="最新斩落词卡"
        latestWord={lastClearedWord}
        emptyPromptTitle="划开目标日语词牌即可解锁读音卡"
        emptyPromptDesc="每斩落一词，这里会展示假名、声调图与例句，方便边玩边巩固。"
        statsTitle="本局忍者词表"
        progressDone={resultsState.length}
        progressTotal={queue.length}
        accuracyPct={
          resultsState.length > 0
            ? Math.round((resultsState.filter((r) => r.isCorrect).length / resultsState.length) * 100)
            : undefined
        }
        maxCombo={maxCombo}
        score={score}
        entries={queue.map((w, idx): GameWordEntry => {
          const found = resultsState.find((r) => r.word.id === w.id);
          return {
            word: w,
            status: found ? (found.isCorrect ? 'cleared' : 'missed') : 'pending',
            meta: `词 ${idx + 1}`,
          };
        })}
        settings={settings}
        landmarkName={landmark.name}
      />
    </div>
  );
};
