import React, { useState } from 'react';

export interface JapanLandmark {
  id: string;
  name: string;
  region: string;
  skyLight: [string, string];
  skyDark: [string, string];
  accent: string;
}

export const JAPAN_LANDMARKS: JapanLandmark[] = [
  { id: 'fuji', name: '富士山', region: '山梨 · 静冈', skyLight: ['#E8F0F8', '#F8E7D8'], skyDark: ['#101B2E', '#2A233A'], accent: '#C84B3E' },
  { id: 'inari', name: '伏见稻荷大社', region: '京都', skyLight: ['#F7EAE2', '#EFE0D0'], skyDark: ['#1E1620', '#2E1F24'], accent: '#C83E2B' },
  { id: 'itsukushima', name: '严岛神社大鸟居', region: '广岛', skyLight: ['#E3EFF7', '#F6EAE0'], skyDark: ['#0F1D2E', '#1E2C42'], accent: '#B83B30' },
  { id: 'skytree', name: '东京晴空塔', region: '东京', skyLight: ['#E4EEF8', '#F0F4FA'], skyDark: ['#0E182B', '#1B2D47'], accent: '#3B6EAE' },
  { id: 'tokyotower', name: '东京塔', region: '东京', skyLight: ['#F5E8E2', '#EAEFF6'], skyDark: ['#181629', '#2A2033'], accent: '#D9483B' },
  { id: 'kaminarimon', name: '浅草雷门', region: '东京', skyLight: ['#F5ECE2', '#EADCD0'], skyDark: ['#1F1722', '#2D2129'], accent: '#B83B30' },
  { id: 'kinkakuji', name: '金阁寺', region: '京都', skyLight: ['#F2EFE2', '#DCE6DC'], skyDark: ['#171E21', '#26241B'], accent: '#C9982E' },
  { id: 'kiyomizu', name: '清水寺舞台', region: '京都', skyLight: ['#F4E8DE', '#E7EEE6'], skyDark: ['#1B1926', '#28212D'], accent: '#C05638' },
  { id: 'himeji', name: '姬路城', region: '兵库', skyLight: ['#E6EFF6', '#F4F6F9'], skyDark: ['#101A28', '#1C293D'], accent: '#4B6B94' },
  { id: 'osaka', name: '大阪城', region: '大阪', skyLight: ['#E6EFEA', '#F3EFE4'], skyDark: ['#111E24', '#1F2F33'], accent: '#2E7D63' },
  { id: 'arashiyama', name: '岚山竹林', region: '京都', skyLight: ['#E4EFE7', '#D5E5D8'], skyDark: ['#0E1C19', '#172C26'], accent: '#2C7A5B' },
  { id: 'rainbowbridge', name: '彩虹大桥', region: '东京台场', skyLight: ['#E2EEF8', '#F2E8F0'], skyDark: ['#0E1729', '#1E2440'], accent: '#4A7BC7' },
  { id: 'hakodate', name: '函馆山夜景', region: '北海道', skyLight: ['#DFE9F4', '#E8ECF4'], skyDark: ['#0B1324', '#192642'], accent: '#3B6EAE' },
  { id: 'shirakawa', name: '白川乡合掌村', region: '岐阜', skyLight: ['#E8EFF5', '#DCE4EC'], skyDark: ['#111A28', '#222F42'], accent: '#5A7696' },
  { id: 'oshino', name: '忍野八海', region: '山梨', skyLight: ['#E2F0EE', '#EFF5F2'], skyDark: ['#0D1D24', '#182F38'], accent: '#2A8578' },
  { id: 'shibuya', name: '涩谷十字路口', region: '东京', skyLight: ['#E8ECF4', '#F2EBF2'], skyDark: ['#111626', '#251F3A'], accent: '#4A6FA5' },
  { id: 'kamakura', name: '镰仓大佛', region: '神奈川', skyLight: ['#E6EFEA', '#EAEFE6'], skyDark: ['#101C20', '#1B2D30'], accent: '#3A7B6D' },
  { id: 'sapporo', name: '札幌电视塔', region: '北海道', skyLight: ['#E4EDF6', '#EDF2F7'], skyDark: ['#0E1928', '#1C2D42'], accent: '#C84B3E' },
  { id: 'naruto', name: '鸣门漩涡', region: '德岛', skyLight: ['#DCECF4', '#CBE0EE'], skyDark: ['#0B1A2A', '#122E44'], accent: '#2B6E9A' },
  { id: 'shuri', name: '冲绳首里城', region: '冲绳', skyLight: ['#F7ECE4', '#E4F0F2'], skyDark: ['#1E1622', '#262030'], accent: '#C03E32' },
];

export function pickRandomLandmark(): JapanLandmark {
  return JAPAN_LANDMARKS[Math.floor(Math.random() * JAPAN_LANDMARKS.length)];
}

function renderLandmarkScene(id: string) {
  switch (id) {
    case 'fuji':
      return (
        <>
          <circle cx="430" cy="110" r="46" fill="#C84B3E" opacity="0.28" />
          <path d="M0 300 Q150 270 280 288 Q430 265 600 296 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
          <path d="M90 305 L268 125 L332 125 L510 305 Z" fill="currentColor" opacity="0.34" />
          <path d="M268 125 L332 125 L368 162 L344 156 L328 174 L310 154 L290 174 L274 158 L250 165 Z" fill="#FFFFFF" opacity="0.72" />
          <path d="M165 305 Q300 320 435 305 L332 390 L268 390 Z" fill="currentColor" opacity="0.14" />
          <ellipse cx="300" cy="336" rx="220" ry="6" fill="#FFFFFF" opacity="0.28" />
          <ellipse cx="300" cy="356" rx="150" ry="4" fill="#FFFFFF" opacity="0.22" />
        </>
      );
    case 'inari':
      return (
        <>
          <circle cx="460" cy="95" r="38" fill="#F5B05A" opacity="0.26" />
          {[0, 1, 2, 3, 4].map((i) => {
            const s = 1 - i * 0.14;
            const y = 310 - i * 26;
            const w = 260 * s;
            const x = 300 - w / 2;
            return (
              <g key={i} opacity={0.48 - i * 0.06}>
                <rect x={x - 18 * s} y={y - 165 * s} width={w + 36 * s} height={12 * s} rx={4 * s} fill="#C83E2B" />
                <rect x={x} y={y - 140 * s} width={w} height={9 * s} rx={2 * s} fill="#C83E2B" />
                <rect x={x + 22 * s} y={y - 155 * s} width={14 * s} height={160 * s} fill="#B83B30" />
                <rect x={x + w - 36 * s} y={y - 155 * s} width={14 * s} height={160 * s} fill="#B83B30" />
              </g>
            );
          })}
          <path d="M0 320 L600 320 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
        </>
      );
    case 'itsukushima':
      return (
        <>
          <circle cx="300" cy="145" r="56" fill="#E8926B" opacity="0.26" />
          <path d="M0 295 Q160 278 300 292 Q440 278 600 295 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
          <path d="M180 185 Q300 205 420 185 L414 198 Q300 218 186 198 Z" fill="#B83B30" opacity="0.52" />
          <rect x="208" y="218" width="184" height="10" fill="#B83B30" opacity="0.48" />
          <rect x="234" y="196" width="16" height="118" fill="#B83B30" opacity="0.52" />
          <rect x="350" y="196" width="16" height="118" fill="#B83B30" opacity="0.52" />
          <path d="M234 316 L250 316 L246 376 L238 376 Z M350 316 L366 316 L362 376 L354 376 Z" fill="#B83B30" opacity="0.2" />
          <ellipse cx="300" cy="342" rx="180" ry="4" fill="#FFFFFF" opacity="0.28" />
        </>
      );
    case 'skytree':
      return (
        <>
          <circle cx="150" cy="105" r="42" fill="#FFFFFF" opacity="0.35" />
          <path d="M275 335 L292 140 L300 35 L308 140 L325 335 Z" fill="currentColor" opacity="0.36" />
          <rect x="278" y="185" width="44" height="16" rx="4" fill="currentColor" opacity="0.46" />
          <rect x="286" y="128" width="28" height="10" rx="3" fill="currentColor" opacity="0.46" />
          <path d="M0 335 L600 335 L600 400 L0 400 Z" fill="currentColor" opacity="0.2" />
          <rect x="70" y="275" width="52" height="60" fill="currentColor" opacity="0.18" />
          <rect x="135" y="250" width="60" height="85" fill="currentColor" opacity="0.2" />
          <rect x="410" y="265" width="56" height="70" fill="currentColor" opacity="0.18" />
          <rect x="480" y="242" width="68" height="93" fill="currentColor" opacity="0.2" />
        </>
      );
    case 'tokyotower':
      return (
        <>
          <circle cx="445" cy="95" r="42" fill="#F5B05A" opacity="0.26" />
          <path d="M225 335 L278 190 L294 70 L300 28 L306 70 L322 190 L375 335 L335 335 L300 250 L265 335 Z" fill="#D9483B" opacity="0.42" />
          <rect x="268" y="220" width="64" height="14" rx="2" fill="#FFFFFF" opacity="0.58" />
          <rect x="284" y="138" width="32" height="11" rx="2" fill="#FFFFFF" opacity="0.58" />
          <path d="M0 335 L600 335 L600 400 L0 400 Z" fill="currentColor" opacity="0.2" />
          <rect x="90" y="278" width="75" height="57" fill="currentColor" opacity="0.16" />
          <rect x="430" y="268" width="84" height="67" fill="currentColor" opacity="0.16" />
        </>
      );
    case 'kaminarimon':
      return (
        <>
          <path d="M120 185 Q300 130 480 185 L465 205 Q300 160 135 205 Z" fill="currentColor" opacity="0.42" />
          <rect x="160" y="200" width="22" height="140" fill="#B83B30" opacity="0.46" />
          <rect x="418" y="200" width="22" height="140" fill="#B83B30" opacity="0.46" />
          <ellipse cx="300" cy="255" rx="44" ry="54" fill="#C83E2B" opacity="0.56" />
          <ellipse cx="300" cy="255" rx="34" ry="44" fill="#E05A47" opacity="0.34" />
          <rect x="280" y="198" width="40" height="8" rx="2" fill="#2A2422" opacity="0.55" />
          <rect x="278" y="306" width="44" height="8" rx="2" fill="#2A2422" opacity="0.55" />
          <path d="M0 340 L600 340 L600 400 L0 400 Z" fill="currentColor" opacity="0.18" />
        </>
      );
    case 'kinkakuji':
      return (
        <>
          <circle cx="470" cy="95" r="38" fill="#E8C25B" opacity="0.28" />
          <path d="M225 148 Q300 100 375 148 Z" fill="#C9982E" opacity="0.46" />
          <rect x="248" y="148" width="104" height="44" fill="#D4A63B" opacity="0.42" />
          <path d="M196 196 L404 196 L382 184 L218 184 Z" fill="currentColor" opacity="0.32" />
          <rect x="224" y="196" width="152" height="50" fill="#D4A63B" opacity="0.4" />
          <path d="M170 250 L430 250 L404 238 L196 238 Z" fill="currentColor" opacity="0.35" />
          <rect x="200" y="250" width="200" height="56" fill="currentColor" opacity="0.28" />
          <path d="M0 306 L600 306 L600 400 L0 400 Z" fill="currentColor" opacity="0.15" />
          <rect x="220" y="314" width="160" height="52" rx="4" fill="#D4A63B" opacity="0.14" />
        </>
      );
    case 'kiyomizu':
      return (
        <>
          <circle cx="150" cy="105" r="42" fill="#E8926B" opacity="0.24" />
          <path d="M0 245 Q140 190 280 230 Q430 170 600 225 L600 400 L0 400 Z" fill="currentColor" opacity="0.18" />
          <path d="M145 190 Q300 128 455 190 Z" fill="currentColor" opacity="0.4" />
          <rect x="175" y="188" width="250" height="44" fill="currentColor" opacity="0.34" />
          <rect x="145" y="232" width="310" height="14" rx="2" fill="currentColor" opacity="0.42" />
          {[180, 225, 270, 315, 360, 405].map((x) => (
            <rect key={x} x={x} y="246" width="10" height="125" fill="currentColor" opacity="0.34" />
          ))}
        </>
      );
    case 'himeji':
      return (
        <>
          <circle cx="465" cy="95" r="40" fill="#FFFFFF" opacity="0.38" />
          <path d="M240 132 L300 92 L360 132 Z" fill="currentColor" opacity="0.34" />
          <rect x="260" y="132" width="80" height="32" fill="#FFFFFF" opacity="0.58" />
          <path d="M205 178 L395 178 L368 158 L232 158 Z" fill="currentColor" opacity="0.36" />
          <rect x="234" y="178" width="132" height="42" fill="#FFFFFF" opacity="0.56" />
          <path d="M165 236 L435 236 L396 212 L204 212 Z" fill="currentColor" opacity="0.38" />
          <rect x="200" y="236" width="200" height="58" fill="#FFFFFF" opacity="0.52" />
          <path d="M140 345 L182 290 L418 290 L460 345 Z" fill="currentColor" opacity="0.28" />
          <path d="M0 345 L600 345 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
        </>
      );
    case 'osaka':
      return (
        <>
          <circle cx="145" cy="105" r="40" fill="#F5B05A" opacity="0.22" />
          <path d="M245 128 L300 92 L355 128 Z" fill="#2E7D63" opacity="0.46" />
          <rect x="262" y="128" width="76" height="32" fill="#FFFFFF" opacity="0.54" />
          <path d="M200 176 L400 176 L370 154 L230 154 Z" fill="#2E7D63" opacity="0.46" />
          <rect x="230" y="176" width="140" height="44" fill="#FFFFFF" opacity="0.52" />
          <path d="M160 238 L440 238 L400 212 L200 212 Z" fill="#2E7D63" opacity="0.44" />
          <rect x="200" y="238" width="200" height="56" fill="#FFFFFF" opacity="0.48" />
          <path d="M115 350 L175 292 L425 292 L485 350 Z" fill="currentColor" opacity="0.3" />
        </>
      );
    case 'arashiyama':
      return (
        <>
          {[48, 96, 152, 224, 376, 444, 502, 552].map((x, idx) => (
            <g key={x} opacity={0.28 + (idx % 3) * 0.1}>
              <rect x={x} y="0" width={idx % 2 === 0 ? 18 : 13} height="400" fill="#2C7A5B" />
              {[75, 165, 255, 335].map((y) => (
                <rect key={y} x={x - 2} y={y} width={idx % 2 === 0 ? 22 : 17} height="4" fill="#FFFFFF" opacity="0.35" />
              ))}
            </g>
          ))}
          <path d="M240 400 Q300 290 360 400 Z" fill="currentColor" opacity="0.14" />
        </>
      );
    case 'rainbowbridge':
      return (
        <>
          <circle cx="300" cy="150" r="48" fill="#E8926B" opacity="0.24" />
          <rect x="172" y="128" width="16" height="190" fill="currentColor" opacity="0.38" />
          <rect x="412" y="128" width="16" height="190" fill="currentColor" opacity="0.38" />
          <path d="M0 245 Q90 220 180 140 Q300 265 420 140 Q510 220 600 245" fill="none" stroke="currentColor" strokeWidth="4" opacity="0.36" />
          <rect x="0" y="242" width="600" height="10" fill="currentColor" opacity="0.4" />
          <path d="M0 318 L600 318 L600 400 L0 400 Z" fill="currentColor" opacity="0.18" />
          <ellipse cx="300" cy="348" rx="220" ry="4" fill="#FFFFFF" opacity="0.26" />
        </>
      );
    case 'hakodate':
      return (
        <>
          <circle cx="480" cy="80" r="24" fill="#FFFFFF" opacity="0.4" />
          <path d="M0 295 Q110 215 190 260 Q300 295 415 245 Q510 198 600 280 L600 400 L0 400 Z" fill="currentColor" opacity="0.24" />
          <path d="M170 290 Q300 248 430 290 L385 400 L215 400 Z" fill="#F5B05A" opacity="0.16" />
          {[225, 250, 275, 300, 325, 350, 375].map((x, i) => (
            <circle key={x} cx={x} cy={312 + (i % 3) * 14} r="3" fill="#F5B05A" opacity="0.48" />
          ))}
        </>
      );
    case 'shirakawa':
      return (
        <>
          <path d="M0 270 Q150 210 300 260 Q450 205 600 265 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
          <path d="M120 290 L210 185 L300 290 Z" fill="currentColor" opacity="0.38" />
          <path d="M150 290 L210 220 L270 290 Z" fill="#FFFFFF" opacity="0.48" />
          <path d="M295 308 L395 190 L495 308 Z" fill="currentColor" opacity="0.42" />
          <path d="M332 308 L395 232 L458 308 Z" fill="#FFFFFF" opacity="0.5" />
          <path d="M0 328 L600 328 L600 400 L0 400 Z" fill="currentColor" opacity="0.14" />
        </>
      );
    case 'oshino':
      return (
        <>
          <path d="M180 230 L282 130 L318 130 L420 230 Z" fill="currentColor" opacity="0.28" />
          <path d="M282 130 L318 130 L338 152 L300 144 L262 152 Z" fill="#FFFFFF" opacity="0.65" />
          <ellipse cx="300" cy="316" rx="220" ry="44" fill="#2A8578" opacity="0.24" />
          <ellipse cx="300" cy="316" rx="150" ry="28" fill="#FFFFFF" opacity="0.22" />
          <path d="M60 288 L110 232 L160 288 Z M455 292 L505 228 L555 292 Z" fill="#2C7A5B" opacity="0.3" />
        </>
      );
    case 'shibuya':
      return (
        <>
          <rect x="45" y="135" width="90" height="190" fill="currentColor" opacity="0.26" />
          <rect x="150" y="175" width="80" height="150" fill="currentColor" opacity="0.2" />
          <rect x="370" y="160" width="90" height="165" fill="currentColor" opacity="0.22" />
          <rect x="475" y="120" width="85" height="205" fill="currentColor" opacity="0.28" />
          <path d="M0 325 L600 325 L600 400 L0 400 Z" fill="currentColor" opacity="0.2" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path key={i} d={`M${160 + i * 62} 335 L${135 + i * 76} 395`} stroke="#FFFFFF" strokeWidth="14" opacity="0.38" />
          ))}
        </>
      );
    case 'kamakura':
      return (
        <>
          <circle cx="300" cy="145" r="72" fill="#FFFFFF" opacity="0.24" />
          <circle cx="300" cy="128" r="34" fill="#3A7B6D" opacity="0.46" />
          <path d="M266 122 Q300 84 334 122 Z" fill="#2E655A" opacity="0.52" />
          <path d="M210 302 Q225 182 300 165 Q375 182 390 302 Z" fill="#3A7B6D" opacity="0.46" />
          <rect x="180" y="302" width="240" height="36" rx="6" fill="currentColor" opacity="0.28" />
          <path d="M0 338 L600 338 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
        </>
      );
    case 'sapporo':
      return (
        <>
          <path d="M250 330 L282 145 L300 60 L318 145 L350 330 Z" fill="#C84B3E" opacity="0.38" />
          <rect x="274" y="195" width="52" height="34" rx="4" fill="#FFFFFF" opacity="0.58" />
          <circle cx="300" cy="212" r="10" fill="#1D2735" opacity="0.35" />
          <path d="M0 330 L600 330 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
          {[75, 118, 162, 438, 482, 526].map((x) => (
            <path key={x} d={`M${x} 330 L${x + 18} 276 L${x + 36} 330 Z`} fill="#2C7A5B" opacity="0.26" />
          ))}
        </>
      );
    case 'naruto':
      return (
        <>
          <path d="M0 165 L600 165 L600 176 L0 176 Z" fill="currentColor" opacity="0.3" />
          <rect x="145" y="128" width="12" height="75" fill="currentColor" opacity="0.32" />
          <rect x="443" y="128" width="12" height="75" fill="currentColor" opacity="0.32" />
          {[96, 70, 46, 24].map((r, i) => (
            <circle key={r} cx="235" cy="296" r={r} fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray={`${42 + i * 10} 26`} opacity={0.28 + i * 0.05} />
          ))}
          {[68, 46, 26].map((r, i) => (
            <circle key={r} cx="425" cy="316" r={r} fill="none" stroke="currentColor" strokeWidth="5" strokeDasharray={`${30 + i * 8} 20`} opacity={0.24 + i * 0.06} />
          ))}
        </>
      );
    case 'shuri':
    default:
      return (
        <>
          <circle cx="465" cy="95" r="40" fill="#F5B05A" opacity="0.24" />
          <path d="M160 198 Q300 142 440 198 Z" fill="#C03E32" opacity="0.46" />
          <rect x="192" y="198" width="216" height="46" fill="#C03E32" opacity="0.4" />
          <path d="M126 244 Q300 202 474 244 Z" fill="#B83B30" opacity="0.46" />
          <rect x="160" y="244" width="280" height="62" fill="#C03E32" opacity="0.36" />
          <path d="M276 306 A24 24 0 0 1 324 306 Z" fill="#1D2735" opacity="0.28" />
          <path d="M0 306 L600 306 L600 400 L0 400 Z" fill="currentColor" opacity="0.16" />
        </>
      );
  }
}

interface Props {
  className?: string;
  landmark?: JapanLandmark;
  showCaption?: boolean;
}

export const JapanLandmarkBackdrop: React.FC<Props> = ({
  className = '',
  landmark: propLandmark,
  showCaption = true,
}) => {
  const [chosen] = useState<JapanLandmark>(() => propLandmark ?? pickRandomLandmark());
  const lm = propLandmark ?? chosen;
  const gradId = `jp-sky-${lm.id}`;

  return (
    <div className={`pointer-events-none select-none overflow-hidden ${className}`} aria-hidden="true">
      {/* Light mode atmospheric sky */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{ background: `linear-gradient(180deg, ${lm.skyLight[0]} 0%, ${lm.skyLight[1]} 100%)` }}
      />
      {/* Dark mode atmospheric sky */}
      <div
        className="absolute inset-0 hidden dark:block"
        style={{ background: `linear-gradient(180deg, ${lm.skyDark[0]} 0%, ${lm.skyDark[1]} 100%)` }}
      />

      {/* Landmark SVG Vector Silhouette */}
      <svg
        viewBox="0 0 600 400"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 w-full h-full text-[#1B365D] dark:text-[#8BB4EE] opacity-80 dark:opacity-55"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.06" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.18" />
          </linearGradient>
        </defs>
        {/* Soft drifting clouds */}
        <g fill="#FFFFFF" opacity="0.32">
          <ellipse cx="120" cy="88" rx="68" ry="16" />
          <ellipse cx="158" cy="82" rx="44" ry="13" />
          <ellipse cx="495" cy="148" rx="74" ry="15" />
        </g>
        {renderLandmarkScene(lm.id)}
      </svg>

      {showCaption && (
        <div className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded-md bg-white/55 dark:bg-[#0E131B]/55 backdrop-blur-sm text-[10px] font-medium text-[#334155]/80 dark:text-[#CBD5E1]/75 tracking-wide">
          {lm.name} · {lm.region}
        </div>
      )}
    </div>
  );
};
