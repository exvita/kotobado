// Live Romaji -> Kana converter + Japanese Mora splitter for pitch accent diagrams

const ROMAJI_MAP: Record<string, string> = {
  // Digraphs / Youon (3-4 chars first)
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ', sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ', zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  shi: 'し', chi: 'ち', tsu: 'つ', fu: 'ふ',
  // Foreign katakana combos
  fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  va: 'ヴぁ', vi: 'ヴぃ', vu: 'ヴ', ve: 'ヴぇ', vo: 'ヴぉ',
  ti: 'てぃ', di: 'でぃ', che: 'ちぇ', she: 'しぇ', je: 'じぇ',
  // Basic 2-char
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ',
  za: 'ざ', zi: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  ta: 'た', tu: 'つ', te: 'て', to: 'と',
  da: 'だ', de: 'で', do: 'ど',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', he: 'へ', ho: 'ほ',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を',
  // Single vowels & prolonged mark
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  '-': 'ー',
};

export function hiraganaToKatakana(str: string): string {
  return str.replace(/[\u3041-\u3096]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
}

export function katakanaToHiragana(str: string): string {
  return str.replace(/[\u30A1-\u30F6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

export function isKatakanaWord(kana: string): boolean {
  return /^[\u30A0-\u30FFー]+$/.test(kana);
}

export function romajiToHiragana(input: string): string {
  const s = input.toLowerCase();
  let out = '';
  let i = 0;

  while (i < s.length) {
    const c = s[i];
    if (c === 'n') {
      const next = s[i + 1];
      if (next === 'n' || next === "'") {
        out += 'ん';
        i += 2;
        continue;
      }
      if (next && !'aiueoyn'.includes(next) && /[a-z]/.test(next)) {
        out += 'ん';
        i += 1;
        continue;
      }
    }

    // Sokuon (double consonant except n/vowels)
    if (
      i + 1 < s.length &&
      s[i] === s[i + 1] &&
      /[bcdfghjklmpqrstvwxyz]/.test(c) &&
      c !== 'n'
    ) {
      out += 'っ';
      i += 1;
      continue;
    }

    // cch -> っち
    if (s.slice(i, i + 3) === 'tch' || s.slice(i, i + 3) === 'cch') {
      out += 'っ';
      i += 1;
      continue;
    }

    let matched = false;
    for (const len of [3, 2, 1]) {
      const slice = s.slice(i, i + len);
      if (ROMAJI_MAP[slice]) {
        out += ROMAJI_MAP[slice];
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      out += c;
      i += 1;
    }
  }
  return out;
}

export function normalizeKanaForCompare(str: string): string {
  return katakanaToHiragana(str.trim().replace(/\s+/g, ''));
}

// Split Japanese kana into morae (counting small ゃゅょぁぃぅぇぉ as merged with previous char)
const SMALL_KANA = new Set(['ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ']);

export function splitMorae(kana: string): string[] {
  const result: string[] = [];
  for (const ch of kana) {
    if (SMALL_KANA.has(ch) && result.length > 0) {
      result[result.length - 1] += ch;
    } else {
      result.push(ch);
    }
  }
  return result;
}

// Returns array of 0 (Low) / 1 (High) for standard Tokyo pitch accent visualization
export function getPitchContour(moraCount: number, pitchKernel: number): number[] {
  if (moraCount <= 0) return [];
  if (moraCount === 1) return [pitchKernel === 1 ? 1 : 0];
  if (pitchKernel === 0) {
    // Heiban: Low-High-High...
    return Array.from({ length: moraCount }, (_, i) => (i === 0 ? 0 : 1));
  }
  if (pitchKernel === 1) {
    // Atamadaka: High-Low-Low...
    return Array.from({ length: moraCount }, (_, i) => (i === 0 ? 1 : 0));
  }
  // Nakadaka / Odaka: Low-High-...-High(at kernel)-Low...
  return Array.from({ length: moraCount }, (_, i) => {
    if (i === 0) return 0;
    return i < pitchKernel ? 1 : 0;
  });
}
