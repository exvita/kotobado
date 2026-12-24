import type { ErrorTag, LessonMeta, VocabWord } from '../types';
import { LESSONS_META_1_5, WORDS_1_5 } from './lessons1to5';
import { LESSONS_META_6_10, WORDS_6_10 } from './lessons6to10';
import { LESSONS_META_11_15, WORDS_11_15 } from './lessons11to15';
import { LESSONS_META_16_20, WORDS_16_20 } from './lessons16to20';
import { LESSONS_META_21_25, WORDS_21_25 } from './lessons21to25';
import { EXTRA_WORDS_1_10 } from './extraVocab1to10';
import { EXTRA_WORDS_11_20 } from './extraVocab11to20';
import { EXTRA_WORDS_21_25 } from './extraVocab21to25';

export const ALL_LESSONS: LessonMeta[] = [
  ...LESSONS_META_1_5,
  ...LESSONS_META_6_10,
  ...LESSONS_META_11_15,
  ...LESSONS_META_16_20,
  ...LESSONS_META_21_25,
];

// Merge original core words first (preserving saved SRS IDs), then append all extra textbook vocabulary deduplicated per lesson
function mergeAndDedupeWords(lists: VocabWord[][]): VocabWord[] {
  const seen = new Set<string>();
  const out: VocabWord[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const lesson = Number(raw.lesson);
      const wordKey = `${lesson}::${raw.word.trim()}`;
      if (seen.has(wordKey)) continue;
      seen.add(wordKey);
      out.push({ ...raw, lesson });
    }
  }
  return out;
}

export const ALL_WORDS: VocabWord[] = mergeAndDedupeWords([
  WORDS_1_5,
  WORDS_6_10,
  WORDS_11_15,
  WORDS_16_20,
  WORDS_21_25,
  EXTRA_WORDS_1_10,
  EXTRA_WORDS_11_20,
  EXTRA_WORDS_21_25,
]);

export const WORD_BY_ID: Record<string, VocabWord> = Object.fromEntries(
  ALL_WORDS.map((w) => [w.id, w])
);

export const WORDS_BY_LESSON: Record<number, VocabWord[]> = {};
for (let i = 1; i <= 25; i++) {
  WORDS_BY_LESSON[i] = ALL_WORDS.filter((w) => w.lesson === i);
}

export const ERROR_TAG_LABELS: Record<ErrorTag, string> = {
  long: '长音',
  sokuon: '促音',
  dakuten: '浊音 / 半浊音',
  youon: '拗音',
  katakana: '片假名外来语',
  verb: '动词分类',
  kanji: '汉字读音',
};

export const POS_COLOR_CLASS: Record<string, string> = {
  名: 'text-[#24477A] dark:text-[#7DA8E8]',
  动Ⅰ: 'text-[#1B7A58] dark:text-[#55CA9D]',
  动Ⅱ: 'text-[#1B7A58] dark:text-[#55CA9D]',
  动Ⅲ: 'text-[#1B7A58] dark:text-[#55CA9D]',
  い形: 'text-[#B45309] dark:text-[#F5B05A]',
  な形: 'text-[#6D28D9] dark:text-[#B494F6]',
  副: 'text-[#0F766E] dark:text-[#5AD0C6]',
  外来语: 'text-[#0369A1] dark:text-[#66C0EE]',
  寒暄语: 'text-[#B83B30] dark:text-[#EE857C]',
  疑问: 'text-[#9A3412] dark:text-[#F29C71]',
  连体: 'text-[#475569] dark:text-[#94A3B8]',
  数词: 'text-[#475569] dark:text-[#94A3B8]',
  接续: 'text-[#475569] dark:text-[#94A3B8]',
};

// Confusable kana sets for spelling tile distractors
export const HIRAGANA_POOL = [
  'あ','い','う','え','お','か','き','く','け','こ','さ','し','す','せ','そ',
  'た','ち','つ','て','と','な','に','ぬ','ね','の','は','ひ','ふ','へ','ほ',
  'ま','み','む','め','も','や','ゆ','よ','ら','り','る','れ','ろ','わ','を','ん',
  'が','ぎ','ぐ','げ','ご','ざ','じ','ず','ぜ','ぞ','だ','ぢ','づ','で','ど',
  'ば','び','ぶ','べ','ぼ','ぱ','ぴ','ぷ','ぺ','ぽ','っ','ゃ','ゅ','ょ',
];

export const KATAKANA_POOL = [
  'ア','イ','ウ','エ','オ','カ','キ','ク','ケ','コ','サ','シ','ス','セ','ソ',
  'タ','チ','ツ','テ','ト','ナ','ニ','ヌ','ネ','ノ','ハ','ヒ','フ','ヘ','ホ',
  'マ','ミ','ム','メ','モ','ヤ','ユ','ヨ','ラ','リ','ル','レ','ロ','ワ','ン',
  'ガ','ギ','グ','ゲ','ゴ','ザ','ジ','ズ','ゼ','ゾ','ダ','デ','ド',
  'バ','ビ','ブ','ベ','ボ','パ','ピ','プ','ペ','ポ','ー','ッ','ャ','ュ','ョ',
];

export const KANA_CONFUSABLES: Record<string, string[]> = {
  は: ['ば', 'ぱ', 'ほ'],
  ば: ['は', 'ぱ', 'び'],
  ぱ: ['は', 'ば', 'ぴ'],
  か: ['が', 'た'],
  が: ['か', 'ざ'],
  き: ['ぎ', 'さ'],
  く: ['ぐ', 'へ'],
  け: ['げ', 'は'],
  こ: ['ご', 'に'],
  さ: ['ざ', 'き', 'ち'],
  し: ['じ', 'つ'],
  じ: ['し', 'ぢ', 'ず'],
  す: ['ず', 'む'],
  せ: ['ぜ', 'さ'],
  そ: ['ぞ', 'ろ'],
  た: ['だ', 'な'],
  ち: ['ぢ', 'さ'],
  つ: ['っ', 'づ', 'し'],
  っ: ['つ', 'う', 'ん'],
  て: ['で', 'と'],
  と: ['ど', 'て'],
  お: ['う', 'あ'],
  う: ['お', 'ー', 'っ'],
  え: ['い', 'お'],
  い: ['え', 'り'],
  シ: ['ツ', 'ジ', 'ン'],
  ツ: ['シ', 'ソ', 'ッ'],
  ソ: ['ン', 'ツ', 'ノ'],
  ン: ['ソ', 'シ', 'ー'],
  ー: ['ン', 'ッ', 'ウ'],
  ッ: ['ツ', 'シ', 'ー'],
  ゃ: ['や', 'ゅ', 'ょ'],
  ゅ: ['ゆ', 'ゃ', 'ょ'],
  ょ: ['よ', 'ゃ', 'ゅ'],
};
