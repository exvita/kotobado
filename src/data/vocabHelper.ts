import type { ErrorTag, PartOfSpeech, VocabWord } from '../types';
import { isKatakanaWord, katakanaToHiragana } from '../services/romaji';

/**
 * Compact tuple for expanding full textbook vocabulary cleanly:
 * [lesson, word, kana, pos, meaning, exampleJp, exampleZh, pitch?]
 */
export type VocabTuple = [
  lesson: number,
  word: string,
  kana: string,
  pos: PartOfSpeech,
  meaning: string,
  exampleJp: string,
  exampleZh: string,
  pitch?: number
];

const KANA_ROMAJI_MAP: Record<string, string> = {
  きゃ: 'kya', きゅ: 'kyu', きょ: 'kyo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho',
  じゃ: 'ja', じゅ: 'ju', じょ: 'jo',
  ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho',
  にゃ: 'nya', にゅ: 'nyu', にょ: 'nyo',
  ひゃ: 'hya', ひゅ: 'hyu', ひょ: 'hyo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo',
  りゃ: 'rya', りゅ: 'ryu', りょ: 'ryo',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', ちぇ: 'che', しぇ: 'she', じぇ: 'je',
  ヴぁ: 'va', ヴぃ: 'vi', ヴぇ: 've', ヴぉ: 'vo', ヴ: 'vu',
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko',
  が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so',
  ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
};

export function kanaToRomaji(rawKana: string): string {
  const s = katakanaToHiragana(rawKana.replace(/[〜～・\s()（）]/g, ''));
  let out = '';
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (ch === 'ー') {
      const lastVowel = out.match(/[aeiou](?=[^aeiou]*$)/)?.[0];
      out += lastVowel ?? '';
      i += 1;
      continue;
    }
    if (ch === 'っ') {
      const nextChunk = KANA_ROMAJI_MAP[s.slice(i + 1, i + 3)] ?? KANA_ROMAJI_MAP[s[i + 1]] ?? '';
      const firstC = nextChunk[0];
      if (firstC && /[bcdfghjklmpqrstvwxyz]/.test(firstC)) {
        out += firstC === 'c' ? 't' : firstC;
      }
      i += 1;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (KANA_ROMAJI_MAP[two]) {
      out += KANA_ROMAJI_MAP[two];
      i += 2;
      continue;
    }
    if (KANA_ROMAJI_MAP[ch]) {
      out += KANA_ROMAJI_MAP[ch];
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

const HAS_KANJI_RE = /[\u4E00-\u9FFF]/;
const HAS_DAKUTEN_RE = /[がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴ]/;
const HAS_YOUON_RE = /[ゃゅょャュョ]/;

export function deriveErrorTags(word: string, kana: string, pos: PartOfSpeech): ErrorTag[] {
  const tags: ErrorTag[] = [];
  if (pos === '外来语' || isKatakanaWord(kana)) tags.push('katakana');
  if (/[ー]/.test(kana) || /(おう|えい|ああ|いい|うう|ええ|おお)/.test(katakanaToHiragana(kana))) {
    tags.push('long');
  }
  if (/[っッ]/.test(kana)) tags.push('sokuon');
  if (HAS_DAKUTEN_RE.test(kana)) tags.push('dakuten');
  if (HAS_YOUON_RE.test(kana)) tags.push('youon');
  if (pos === '动Ⅰ' || pos === '动Ⅱ' || pos === '动Ⅲ') tags.push('verb');
  if (HAS_KANJI_RE.test(word)) tags.push('kanji');
  return tags;
}

export function expandVocabTuples(tuples: VocabTuple[], prefix = 'x'): VocabWord[] {
  const seqByLesson: Record<number, number> = {};
  return tuples.map(([lesson, word, kana, pos, meaning, exampleJp, exampleZh, pitch = 0]) => {
    seqByLesson[lesson] = (seqByLesson[lesson] ?? 0) + 1;
    const seq = String(seqByLesson[lesson]).padStart(2, '0');
    const id = `l${String(lesson).padStart(2, '0')}-${prefix}${seq}`;
    const hasKanji = HAS_KANJI_RE.test(word);
    return {
      id,
      lesson,
      word,
      kana,
      kanji: hasKanji ? word : undefined,
      romaji: kanaToRomaji(kana),
      pitch,
      pos,
      meaning,
      exampleJp,
      exampleZh,
      tags: deriveErrorTags(word, kana, pos),
    };
  });
}
