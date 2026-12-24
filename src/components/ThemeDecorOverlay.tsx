import React from 'react';
import type { ThemeEffectMode } from '../types';

const SNOWFLAKES = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.3 + (i % 3) * 1.9) % 100}%`,
  size: i % 4 === 0 ? 14 : i % 3 === 0 ? 10 : 6,
  duration: `${8 + (i % 6) * 2.2}s`,
  delay: `${-(i * 0.75)}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (12 + (i % 4) * 8)}px`,
  glyph: i % 5 === 0,
}));

const FAIRY_LIGHTS = [
  '#EF4444', '#FACC15', '#22C55E', '#60A5FA',
  '#F97316', '#F43F5E', '#FDE047', '#34D399',
  '#60A5FA', '#EF4444', '#FACC15', '#22C55E',
  '#F43F5E', '#FDE047', '#60A5FA', '#F97316',
];

interface Props {
  effect: ThemeEffectMode;
}

export const ThemeDecorOverlay: React.FC<Props> = ({ effect }) => {
  if (effect === 'christmas') {
    return (
      <div className="pointer-events-none select-none overflow-hidden" aria-hidden="true">
        {/* Top fairy string lights */}
        <div className="fixed top-0 inset-x-0 z-40 h-7 overflow-hidden">
          <svg
            viewBox="0 0 1200 42"
            preserveAspectRatio="none"
            className="w-full h-full"
          >
            <path
              d="M0,4 Q75,28 150,8 T300,10 T450,8 T600,10 T750,8 T900,10 T1050,8 T1200,4"
              fill="none"
              stroke="#1E3A30"
              strokeWidth="2.5"
            />
          </svg>
          <div className="absolute inset-x-0 top-0 flex items-start justify-around px-1">
            {FAIRY_LIGHTS.map((color, idx) => (
              <span
                key={idx}
                className="animate-fairy rounded-full shrink-0"
                style={{
                  width: 9,
                  height: 11,
                  marginTop: idx % 2 === 0 ? 5 : 10,
                  backgroundColor: color,
                  boxShadow: `0 0 8px 2px ${color}CC, 0 0 16px 3px ${color}55`,
                  animationDuration: `${1.8 + (idx % 4) * 0.45}s`,
                  animationDelay: `${-(idx * 0.28)}s`,
                }}
              />
            ))}
          </div>
        </div>

        {/* Gentle falling snowflakes */}
        <div className="fixed inset-0 z-10 overflow-hidden pointer-events-none">
          {SNOWFLAKES.map((flake) => (
            <span
              key={flake.id}
              className="animate-snow absolute -top-6 text-[#6B9EC0]/75 dark:text-white/80"
              style={{
                left: flake.left,
                fontSize: `${flake.size}px`,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                ['--snow-drift' as string]: flake.drift,
              }}
            >
              {flake.glyph ? '❄' : '•'}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (effect === 'sheep') {
    return (
      <div className="pointer-events-none select-none overflow-hidden" aria-hidden="true">
        {/* Top corner auspicious red & gold lanterns */}
        <div className="fixed top-0 left-1.5 sm:left-5 z-40 animate-lantern">
          <svg width="28" height="48" viewBox="0 0 36 60">
            <line x1="18" y1="0" x2="18" y2="10" stroke="#B8860B" strokeWidth="2" />
            <rect x="12" y="9" width="12" height="4" rx="1" fill="#C9972C" />
            <ellipse cx="18" cy="27" rx="13" ry="15" fill="#C02A22" />
            <ellipse cx="18" cy="27" rx="7" ry="14" fill="none" stroke="#EAB308" strokeWidth="0.9" opacity="0.55" />
            <text x="18" y="31" textAnchor="middle" fill="#FCE5A2" fontSize="11" fontWeight="700">福</text>
            <rect x="12" y="40" width="12" height="4" rx="1" fill="#C9972C" />
            <line x1="15" y1="44" x2="14" y2="56" stroke="#C02A22" strokeWidth="1.6" />
            <line x1="18" y1="44" x2="18" y2="58" stroke="#EAB308" strokeWidth="1.6" />
            <line x1="21" y1="44" x2="22" y2="56" stroke="#C02A22" strokeWidth="1.6" />
          </svg>
        </div>
        <div className="fixed top-0 right-1.5 sm:right-5 z-40 animate-lantern" style={{ animationDelay: '-1.8s' }}>
          <svg width="28" height="48" viewBox="0 0 36 60">
            <line x1="18" y1="0" x2="18" y2="10" stroke="#B8860B" strokeWidth="2" />
            <rect x="12" y="9" width="12" height="4" rx="1" fill="#C9972C" />
            <ellipse cx="18" cy="27" rx="13" ry="15" fill="#C02A22" />
            <ellipse cx="18" cy="27" rx="7" ry="14" fill="none" stroke="#EAB308" strokeWidth="0.9" opacity="0.55" />
            <text x="18" y="31" textAnchor="middle" fill="#FCE5A2" fontSize="11" fontWeight="700">羊</text>
            <rect x="12" y="40" width="12" height="4" rx="1" fill="#C9972C" />
            <line x1="15" y1="44" x2="14" y2="56" stroke="#C02A22" strokeWidth="1.6" />
            <line x1="18" y1="44" x2="18" y2="58" stroke="#EAB308" strokeWidth="1.6" />
            <line x1="21" y1="44" x2="22" y2="56" stroke="#C02A22" strokeWidth="1.6" />
          </svg>
        </div>

        {/* Soft auspicious golden clouds watermark */}
        <svg
          className="fixed bottom-12 right-0 w-44 h-28 sm:w-64 sm:h-40 opacity-[0.14] z-0"
          viewBox="0 0 220 120"
          fill="none"
        >
          <path
            d="M30 92 Q50 58 84 74 Q102 36 146 52 Q180 34 210 68 L220 120 L0 120 Z"
            fill="#C9972C"
          />
          <path
            d="M65 95 C72 80, 96 80, 102 92 M118 82 C126 66, 152 66, 160 80"
            stroke="#A8261E"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>

        {/* Subtle golden seal badge */}
        <div className="hidden md:flex fixed bottom-14 left-5 z-20 items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#A8261E]/10 dark:bg-[#C9972C]/15 border border-[#C9972C]/35 text-[11px] font-semibold text-[#A8261E] dark:text-[#F2C96B] tracking-widest">
          <span>羊年大吉</span>
        </div>
      </div>
    );
  }

  return null;
};
