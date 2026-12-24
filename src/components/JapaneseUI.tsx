import React, { useState } from 'react';
import { Download, Volume2, WifiOff, X } from 'lucide-react';
import type { KanjiDisplayMode, VocabWord } from '../types';
import { getPitchContour, splitMorae } from '../services/romaji';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const JapaneseWordDisplay: React.FC<{
  word: VocabWord;
  mode: KanjiDisplayMode;
  className?: string;
}> = ({ word, mode, className = '' }) => {
  const hasKanjiDiff = word.word !== word.kana;
  if (mode === 'kana' || !hasKanjiDiff) {
    return <span className={`font-jp ${className}`}>{word.kana}</span>;
  }
  if (mode === 'kanji') {
    return <span className={`font-jp ${className}`}>{word.word}</span>;
  }
  return (
    <ruby className={`font-jp ${className}`}>
      {word.word}
      <rt>{word.kana}</rt>
    </ruby>
  );
};

export const PitchAccentChart: React.FC<{
  kana: string;
  pitch: number;
  compact?: boolean;
}> = ({ kana, pitch, compact = false }) => {
  const morae = splitMorae(kana);
  const contour = getPitchContour(morae.length, pitch);
  if (morae.length === 0) return null;

  const step = compact ? 22 : 28;
  const padX = 14;
  const w = Math.max(80, morae.length * step + padX * 2);
  const highY = compact ? 10 : 12;
  const lowY = compact ? 26 : 32;
  const textY = compact ? 42 : 52;
  const h = compact ? 48 : 60;

  const pts = morae.map((_, i) => ({
    x: padX + i * step + step / 2 - 4,
    y: contour[i] === 1 ? highY : lowY,
    isDrop: pitch > 0 && i === pitch - 1 && i < morae.length - 1,
  }));

  const pathD = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  return (
    <div className="inline-flex flex-col items-start">
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className="overflow-visible text-[#24477A] dark:text-[#7DA8E8]"
        aria-label={`声调 ${pitch} 型`}
      >
        <path
          d={pathD}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.8}
        />
        {pts.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={p.isDrop ? 4.2 : 3}
              fill={p.isDrop ? '#B83B30' : contour[i] === 1 ? 'currentColor' : 'none'}
              stroke={p.isDrop ? '#B83B30' : 'currentColor'}
              strokeWidth={1.8}
            />
            <text
              x={p.x}
              y={textY}
              textAnchor="middle"
              className="font-jp fill-[#1D2735] dark:fill-[#E8EEF6]"
              fontSize={compact ? 11 : 13}
            >
              {morae[i]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export const WaveformBars: React.FC<{ active: boolean }> = ({ active }) => {
  const heights = [0.45, 0.9, 0.65, 1, 0.72, 0.85, 0.5];
  return (
    <div className="flex items-center justify-center gap-1 h-6" aria-hidden="true">
      {heights.map((scale, i) => (
        <span
          key={i}
          className={`w-1 rounded-full bg-current transition-transform duration-150 ${active ? 'wave-bar-anim' : ''}`}
          style={{
            height: `${Math.round(scale * 22)}px`,
            animationDelay: active ? `${i * 0.08}s` : undefined,
          }}
        />
      ))}
    </div>
  );
};

export const SpeakButton: React.FC<{
  onClick: () => void;
  label?: string;
  size?: 'sm' | 'md';
  active?: boolean;
}> = ({ onClick, label = '发音', size = 'md', active = false }) => {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24477A] dark:focus-visible:ring-[#7DA8E8] ${
        size === 'sm' ? 'px-2.5 py-1.5 text-xs min-h-[34px]' : 'px-3.5 py-2 text-sm min-h-[40px]'
      } ${
        active
          ? 'bg-[#24477A] text-white border-[#24477A] dark:bg-[#5E8FD4] dark:text-[#0E131B] dark:border-[#5E8FD4]'
          : 'bg-white dark:bg-[#1B2535] border-[#DCE2EA] dark:border-[#2C3A4F] text-[#24477A] dark:text-[#98BDF0] hover:bg-[#EFF3F8] dark:hover:bg-[#233044]'
      }`}
      aria-label={label}
    >
      <Volume2 className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      <span>{label}</span>
    </button>
  );
};

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-sm min-h-[40px]'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>安装到桌面</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCE2EA] dark:border-[#2C3A4F] bg-white dark:bg-[#161E2B] text-[#1D2735] dark:text-[#E8EEF6] font-medium hover:bg-[#EEF2F6] dark:hover:bg-[#1F2B3D] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-sm min-h-[40px]'
          }`}
        >
          <Download className="w-4 h-4" />
          <span>添加到主屏</span>
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#161E2B] border border-[#DCE2EA] dark:border-[#2C3A4F] p-6 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-[#1D2735] dark:text-[#E8EEF6]">在 iPhone / iPad 安装</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg hover:bg-[#EEF2F6] dark:hover:bg-[#233044] cursor-pointer"
                  aria-label="关闭"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#475569] dark:text-[#B5C1D2] list-decimal list-inside">
                <li>点击 Safari 底部的「分享」按钮。</li>
                <li>向下滑动并选择「添加到主屏幕」。</li>
                <li>即可像原生应用一样离线背词。</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full py-2.5 rounded-lg bg-[#24477A] dark:bg-[#6D9BE0] text-white dark:text-[#0E131B] text-sm font-medium cursor-pointer"
              >
                知道了
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-40 inline-flex items-center gap-2 rounded-lg bg-[#B45309] text-white px-3.5 py-2 text-xs font-medium shadow-md">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>离线模式运行中 · 词表与进度已保存在本地</span>
    </div>
  );
};
