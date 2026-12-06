import { getLocalDateKey, getLocalIsoWeekKey } from '../lib/dateUtils';
import { sanitizeTokensWithKnownKanji } from '../lib/orthography';
import { computeJlptProgress, createInitialSRS, createKnownSRS } from '../lib/srs';
import type {
  AppDatabaseState,
  CalibrationQuestion,
  CalibrationSummary,
  DailyListeningTask,
  DailyReadingTask,
  GrammarPoint,
  KanjiItem,
  PassageToken,
  WeeklyWritingTask,
  WordItem,
} from '../types';
import { createSeedKanji } from './n5Kanji';
import { createSeedWords } from './n5Words';
import { SEED_NAME_DRILLS } from './nameDrills';

export const CALIBRATION_QUESTIONS: CalibrationQuestion[] = [
  // Tier 1 (Survival N5)
  {
    id: 'cal_1',
    tier: 1,
    category: 'vocab',
    prompt: 'What does this word mean?',
    japanese: '水（みず）',
    choices: ['water', 'fire', 'tree', 'mountain'],
    correctIndex: 0,
    testedWordIds: ['w_mizu'],
    testedKanjiChars: ['水'],
  },
  {
    id: 'cal_2',
    tier: 1,
    category: 'kanji',
    prompt: 'Which day of the week is this?',
    japanese: '土曜日',
    choices: ['Saturday', 'Sunday', 'Thursday', 'Tuesday'],
    correctIndex: 0,
    testedWordIds: ['w_doyoubi'],
    testedKanjiChars: ['土', '日'],
  },
  {
    id: 'cal_3',
    tier: 1,
    category: 'vocab',
    prompt: 'How do you read this price?',
    japanese: '千円',
    choices: ['せんえん (1,000 yen)', 'ひゃくえん (100 yen)', 'まんえん (10,000 yen)', 'ちえん'],
    correctIndex: 0,
    testedWordIds: ['w_senen'],
    testedKanjiChars: ['千', '円'],
  },
  {
    id: 'cal_4',
    tier: 1,
    category: 'name',
    prompt: 'How do you read this common Japanese surname?',
    japanese: '田中',
    subtext: 'Person name',
    choices: ['たなか', 'たちゅう', 'だなか', 'やまもと'],
    correctIndex: 0,
    testedKanjiChars: ['田', '中'],
  },

  // Tier 2 (Time, School, Directions, Family)
  {
    id: 'cal_5',
    tier: 2,
    category: 'kanji',
    prompt: 'What is the reading of this irregular time word?',
    japanese: '今日',
    choices: ['きょう (today)', 'こんじつ (today)', 'あした (tomorrow)', 'きのう (yesterday)'],
    correctIndex: 0,
    testedWordIds: ['w_kyou'],
    testedKanjiChars: ['今', '日'],
  },
  {
    id: 'cal_6',
    tier: 2,
    category: 'vocab',
    prompt: 'What does this sentence say?',
    japanese: '午前九時に学校へ行きます。',
    choices: [
      'I go to school at 9:00 A.M.',
      'I go home from school at 9:00 P.M.',
      'School starts at 9:30 A.M.',
      'I met my teacher at 9:00 A.M.',
    ],
    correctIndex: 0,
    testedWordIds: ['w_gozen', 'w_gakkou'],
    testedKanjiChars: ['午', '前', '学'],
  },
  {
    id: 'cal_7',
    tier: 2,
    category: 'vocab',
    prompt: 'Choose the right meaning:',
    japanese: '駅の後ろに大きい山があります。',
    choices: [
      'There is a big mountain behind the station.',
      'There is a small shop in front of the station.',
      'There is a big river to the left of the station.',
      'There is an old temple inside the mountain.',
    ],
    correctIndex: 0,
    testedWordIds: ['w_ushiro', 'w_ookii', 'w_yama'],
    testedKanjiChars: ['後', '大', '山'],
  },
  {
    id: 'cal_8',
    tier: 2,
    category: 'grammar',
    prompt: 'Pick the natural particle to complete the sentence:',
    japanese: '毎朝、バス（　）会社へ行きます。',
    subtext: 'Every morning, I go to work by bus.',
    choices: ['で', 'を', 'が', 'から'],
    correctIndex: 0,
    testedWordIds: ['w_mainichi'],
    testedKanjiChars: ['毎'],
  },

  // Tier 3 (Core N5 Verbs & Places)
  {
    id: 'cal_9',
    tier: 3,
    category: 'vocab',
    prompt: 'What does this sentence mean?',
    japanese: '友達と駅で話しました。',
    choices: [
      'I talked with my friend at the station.',
      'I bought a ticket for my friend at the station.',
      'I waited for my friend outside the station.',
      'I walked from the station with my friend.',
    ],
    correctIndex: 0,
    testedWordIds: ['w_tomodachi', 'w_eki', 'w_hanasu'],
    testedKanjiChars: ['友', '駅', '話'],
  },
  {
    id: 'cal_10',
    tier: 3,
    category: 'kanji',
    prompt: 'How do you read this common sign?',
    japanese: '出口',
    subtext: 'Station / building sign',
    choices: ['でぐち (Exit)', 'いりぐち (Entrance)', 'きたぐち (North Exit)', 'しゅっこう'],
    correctIndex: 0,
    testedWordIds: ['w_deguchi'],
    testedKanjiChars: ['出', '口'],
  },
  {
    id: 'cal_11',
    tier: 3,
    category: 'vocab',
    prompt: 'Pick the matching verb:',
    japanese: '毎日、日本語の本を（　）。',
    subtext: 'Every day, I read a Japanese book.',
    choices: ['読みます', '書きます', '聞きます', '飲みます'],
    correctIndex: 0,
    testedWordIds: ['w_yomu'],
    testedKanjiChars: ['読', '書', '聞', '飲'],
  },
  {
    id: 'cal_12',
    tier: 3,
    category: 'grammar',
    prompt: 'How do you politely ask someone to wait a little?',
    japanese: 'ちょっと（　）。',
    choices: ['待ってください', '待ってあります', '待ちました', '待たないです'],
    correctIndex: 0,
    testedWordIds: ['w_matsu', 'w_kudasai'],
  },

  // Tier 4 (Late-N5 & Early-N4 Bridge)
  {
    id: 'cal_13',
    tier: 4,
    category: 'vocab',
    prompt: 'What does this expression mean?',
    japanese: '天気',
    choices: ['weather', 'electricity', 'train', 'newspaper'],
    correctIndex: 0,
    testedWordIds: ['w_tenki'],
    testedKanjiChars: ['天', '気'],
  },
  {
    id: 'cal_14',
    tier: 4,
    category: 'name',
    prompt: 'Which famous Tokyo station is this?',
    japanese: '新宿',
    subtext: 'JR Yamanote Line terminal',
    choices: ['しんじゅく (Shinjuku)', 'しぶや (Shibuya)', 'しながわ (Shinagawa)', 'うえの (Ueno)'],
    correctIndex: 0,
    testedKanjiChars: ['新', '宿'],
  },
  {
    id: 'cal_15',
    tier: 4,
    category: 'grammar',
    prompt: 'Choose the right form for "I want to go to Kyoto":',
    japanese: '京都へ（　）。',
    choices: ['行きたいです', '行っています', '行くましょう', '行きました'],
    correctIndex: 0,
    testedWordIds: ['w_kyoto', 'w_iku'],
  },
  {
    id: 'cal_16',
    tier: 4,
    category: 'grammar',
    prompt: 'Choose the right meaning:',
    japanese: '今、友達とカフェで話しています。',
    choices: [
      'Right now, I am talking with a friend at a cafe.',
      'Tomorrow, I will meet a friend at a cafe.',
      'Yesterday, I used to work at a cafe.',
      'I want to talk with my friend at a cafe.',
    ],
    correctIndex: 0,
    testedGrammarIds: ['gram_teiru'],
  },
];

export function applyCalibrationResults(
  seedWords: WordItem[],
  seedKanji: KanjiItem[],
  answers: Record<string, number | null>,
  now = Date.now()
): {
  words: WordItem[];
  kanji: KanjiItem[];
  summary: CalibrationSummary;
} {
  const tierTotals: Record<number, { correct: number; total: number }> = {
    1: { correct: 0, total: 0 },
    2: { correct: 0, total: 0 },
    3: { correct: 0, total: 0 },
    4: { correct: 0, total: 0 },
  };

  const explicitlyKnownWords = new Set<string>();
  const explicitlyLearningWords = new Set<string>();
  const explicitlyKnownKanji = new Set<string>();
  const explicitlyLearningKanji = new Set<string>();

  let totalCorrect = 0;

  for (const q of CALIBRATION_QUESTIONS) {
    const picked = answers[q.id];
    const isCorrect = picked === q.correctIndex;
    tierTotals[q.tier].total += 1;
    if (isCorrect) {
      tierTotals[q.tier].correct += 1;
      totalCorrect += 1;
      q.testedWordIds?.forEach((id) => explicitlyKnownWords.add(id));
      q.testedKanjiChars?.forEach((ch) => explicitlyKnownKanji.add(ch));
    } else {
      q.testedWordIds?.forEach((id) => explicitlyLearningWords.add(id));
      q.testedKanjiChars?.forEach((ch) => explicitlyLearningKanji.add(ch));
    }
  }

  // Group counts per tier so partial scores can split cleanly
  const wordTierCounts: Record<number, number> = {};
  const wordTierIdx: Record<number, number> = {};
  const kanjiTierCounts: Record<number, number> = {};
  const kanjiTierIdx: Record<number, number> = {};

  for (const w of seedWords) {
    const t = w.tier ?? 4;
    wordTierCounts[t] = (wordTierCounts[t] ?? 0) + 1;
  }
  for (const k of seedKanji) {
    const t = k.tier ?? 4;
    kanjiTierCounts[t] = (kanjiTierCounts[t] ?? 0) + 1;
  }

  const tierDecision = (tier: number, idx: number, totalInTier: number, isN4: boolean) => {
    if (isN4) return 'unseen' as const;
    const stats = tierTotals[tier];
    const ratio = stats.total > 0 ? stats.correct / stats.total : 0;
    if (ratio >= 0.75) return 'known' as const;
    if (ratio >= 0.4) {
      return idx < Math.ceil(totalInTier / 2) ? ('known' as const) : ('learning' as const);
    }
    return tier <= 2 ? ('learning' as const) : ('unseen' as const);
  };

  const words: WordItem[] = seedWords.map((w) => {
    const tier = w.tier ?? 4;
    const idx = wordTierIdx[tier] ?? 0;
    wordTierIdx[tier] = idx + 1;

    let status = tierDecision(tier, idx, wordTierCounts[tier] ?? 1, w.jlpt !== 'N5');
    if (explicitlyLearningWords.has(w.id)) {
      status = 'learning';
    } else if (explicitlyKnownWords.has(w.id)) {
      status = 'known';
    }

    return {
      ...w,
      status,
      srs: status === 'known' ? createKnownSRS(now) : createInitialSRS(now),
    };
  });

  const kanji: KanjiItem[] = seedKanji.map((k) => {
    const tier = k.tier ?? 4;
    const idx = kanjiTierIdx[tier] ?? 0;
    kanjiTierIdx[tier] = idx + 1;

    let status = tierDecision(tier, idx, kanjiTierCounts[tier] ?? 1, k.jlpt !== 'N5');
    if (explicitlyLearningKanji.has(k.char)) {
      status = 'learning';
    } else if (explicitlyKnownKanji.has(k.char)) {
      status = 'known';
    }

    return {
      ...k,
      status,
      srs: status === 'known' ? createKnownSRS(now) : createInitialSRS(now),
    };
  });

  const knownWordsCount = words.filter((w) => w.status === 'known').length;
  const knownKanjiCount = kanji.filter((k) => k.status === 'known').length;
  const learningCount =
    words.filter((w) => w.status === 'learning').length +
    kanji.filter((k) => k.status === 'learning').length;

  return {
    words,
    kanji,
    summary: {
      totalCorrect,
      totalQuestions: CALIBRATION_QUESTIONS.length,
      knownWordsCount,
      knownKanjiCount,
      learningCount,
      completedAt: now,
    },
  };
}

export function createSeedGrammar(currentWeekKey: string): GrammarPoint[] {
  return [
    {
      id: 'gram_teiru',
      pattern: '〜ています',
      meaning: 'is doing ~ / ongoing action or state',
      formation: 'Verb (て-form) + います',
      explanation:
        'Used both for actions happening right now ("I am reading a book") and ongoing habits or states ("I live in Tokyo", "I know Tanaka").',
      jlpt: 'N5',
      weekKey: currentWeekKey,
      examples: [
        {
          ja: '今、駅の前で友達を待っています。',
          reading: 'いま、えきのまえでともだちをまっています。',
          en: 'Right now, I am waiting for my friend in front of the station.',
        },
        {
          ja: '私は毎日、日本語を勉強しています。',
          reading: 'わたしはまいにち、にほんごをべんきょうしています。',
          en: 'I study Japanese every day.',
        },
        {
          ja: '兄は東京に住んでいます。',
          reading: 'あにはとうきょうにすんでいます。',
          en: 'My older brother lives in Tokyo.',
        },
      ],
      exercises: [
        {
          id: 'ex_teiru_1',
          prompt: '今、カフェでコーヒーを（　）。',
          promptTranslation: 'Right now, I am drinking coffee at a cafe.',
          choices: ['飲んでいます', '飲みます', '飲みました', '飲みたいです'],
          correctIndex: 0,
          explanation: 'Use て-form + います (飲んでいます) for an action in progress right now.',
        },
        {
          id: 'ex_teiru_2',
          prompt: '田中さんは今、日本語の本を（　）。',
          promptTranslation: 'Tanaka is reading a Japanese book right now.',
          choices: ['読んでいます', '読みました', '読むています', '読んであります'],
          correctIndex: 0,
          explanation: '読む (u-verb ending in む) becomes 読んで + います → 読んでいます.',
        },
        {
          id: 'ex_teiru_3',
          prompt: '姉は大学の近くで（　）。',
          promptTranslation: 'My older sister works near the university.',
          choices: ['働いています', '働きます', '働くいます', '働きました'],
          correctIndex: 0,
          explanation: '働く becomes 働いて + います to express an ongoing occupation.',
        },
        {
          id: 'ex_teiru_4',
          prompt: '雨が（　）から、電車で行きましょう。',
          promptTranslation: 'Since it is raining, let’s go by train.',
          choices: ['降っています', '降ります', '降りています', '降りました'],
          correctIndex: 0,
          explanation: '降る becomes 降って + います for rain currently falling.',
        },
      ],
      completed: false,
    },
    {
      id: 'gram_tai',
      pattern: '〜たいです',
      meaning: 'want to do ~',
      formation: 'Verb (ます-stem) + たいです',
      explanation:
        'Attach たいです to the ます-stem of a verb to express what you want to do. It conjugates like an い-adjective (〜たくないです / 〜たかったです).',
      jlpt: 'N5',
      weekKey: currentWeekKey,
      examples: [
        {
          ja: '来年、京都へ旅行したいです。',
          reading: 'らいねん、きょうとへりょこうしたいです。',
          en: 'Next year, I want to travel to Kyoto.',
        },
        {
          ja: '駅前の店でパンを買いたいです。',
          reading: 'えきまえのみせでパンをかいたいです。',
          en: 'I want to buy bread at the shop in front of the station.',
        },
        {
          ja: '今日は疲れたので、早く帰りたいです。',
          reading: 'きょうはつかれたので、はやくかえりたいです。',
          en: 'I am tired today, so I want to go home early.',
        },
      ],
      exercises: [
        {
          id: 'ex_tai_1',
          prompt: '日本のおすしを（　）。',
          promptTranslation: 'I want to eat Japanese sushi.',
          choices: ['食べたいです', '食べるたいです', '食べてたいです', '食べたいます'],
          correctIndex: 0,
          explanation: 'Drop ます from 食べます → 食べ + たいです.',
        },
        {
          id: 'ex_tai_2',
          prompt: '新しい時計を（　）。',
          promptTranslation: 'I want to buy a new watch.',
          choices: ['買いたいです', '買うたいです', '買ってたいです', '買いたいでした'],
          correctIndex: 0,
          explanation: '買います stem is 買い + たいです → 買いたいです.',
        },
        {
          id: 'ex_tai_3',
          prompt: '週末は家でゆっくり（　）。',
          promptTranslation: 'On the weekend I want to rest leisurely at home.',
          choices: ['休みたいです', '休むたいです', '休んでたいです', '休まいたいです'],
          correctIndex: 0,
          explanation: '休みます stem is 休み + たいです.',
        },
        {
          id: 'ex_tai_4',
          prompt: '今日は外へ（　）です。（negative: don’t want to go out）',
          promptTranslation: 'Today I don’t want to go outside.',
          choices: ['出たくない', '出ないたい', '出てない', '出たいじゃない'],
          correctIndex: 0,
          explanation: '〜たい conjugates like an い-adjective: drop い and add くない → 出たくないです.',
        },
      ],
      completed: false,
    },
    {
      id: 'gram_tekara',
      pattern: '〜てから',
      meaning: 'after doing ~',
      formation: 'Verb (て-form) + から',
      explanation:
        'Shows strict sequence: Action A happens first, and then Action B follows ("After eating breakfast, I go to work").',
      jlpt: 'N5',
      weekKey: `${currentWeekKey}-bonus-1`,
      examples: [
        {
          ja: '朝ご飯を食べてから、駅へ行きます。',
          reading: 'あさごはんをたべてから、えきへいきます。',
          en: 'After eating breakfast, I go to the station.',
        },
        {
          ja: '仕事が終わってから、友達と会います。',
          reading: 'しごとがおわってから、ともだちとあいます。',
          en: 'After work finishes, I will meet my friend.',
        },
      ],
      exercises: [
        {
          id: 'ex_tekara_1',
          prompt: '手を（　）から、ご飯を食べます。',
          promptTranslation: 'After washing my hands, I eat.',
          choices: ['洗って', '洗う', '洗います', '洗った'],
          correctIndex: 0,
          explanation: 'から ("after") attaches directly to the て-form: 洗ってから.',
        },
        {
          id: 'ex_tekara_2',
          prompt: '宿題を（　）から、テレビを見ます。',
          promptTranslation: 'After doing homework, I watch TV.',
          choices: ['してから', 'するから', 'したから', 'しますから'],
          correctIndex: 0,
          explanation: 'The て-form of する is して → してから.',
        },
        {
          id: 'ex_tekara_3',
          prompt: '日本へ（　）から、毎日日本語を話しています。',
          promptTranslation: 'Ever since coming to Japan, I speak Japanese every day.',
          choices: ['来て', '来る', '来ます', '来た'],
          correctIndex: 0,
          explanation: '来る て-form is 来て (きて) → 来てから.',
        },
      ],
      completed: false,
    },
    {
      id: 'gram_kotogadekiru',
      pattern: '〜ことができます',
      meaning: 'can do ~ / be able to ~',
      formation: 'Verb (dictionary form) + ことができます',
      explanation:
        'A polite, versatile way to say you can do something (or are permitted to do something). Great bridge from N5 into N4.',
      jlpt: 'N4',
      weekKey: `${currentWeekKey}-bonus-2`,
      examples: [
        {
          ja: '日本語の新聞を少し読むことができます。',
          reading: 'にほんごのしんぶんをすこしよむことができます。',
          en: 'I can read Japanese newspapers a little.',
        },
        {
          ja: 'ここで電車のきっぷを買うことができます。',
          reading: 'ここででんしゃのきっぷをかうことができます。',
          en: 'You can buy train tickets here.',
        },
      ],
      exercises: [
        {
          id: 'ex_koto_1',
          prompt: 'ひらがなとカタカナを（　）ことができます。',
          promptTranslation: 'I can write hiragana and katakana.',
          choices: ['書く', '書いて', '書き', '書きます'],
          correctIndex: 0,
          explanation: 'ことができます always attaches to the dictionary (plain non-past) form: 書く.',
        },
        {
          id: 'ex_koto_2',
          prompt: 'この店でコーヒーを（　）ことができますか。',
          promptTranslation: 'Can I drink coffee at this shop?',
          choices: ['飲む', '飲んで', '飲み', '飲んだ'],
          correctIndex: 0,
          explanation: 'Use the dictionary form 飲む before ことができます.',
        },
        {
          id: 'ex_koto_3',
          prompt: 'まだ長い漢字を（　）。',
          promptTranslation: 'I still cannot write long kanji.',
          choices: [
            '書くことができません',
            '書いてことができません',
            '書かないことができます',
            '書きことできません',
          ],
          correctIndex: 0,
          explanation: 'Negate できます → できません: 書くことができません.',
        },
      ],
      completed: false,
    },
    {
      id: 'gram_hougaii',
      pattern: '〜ほうがいいです',
      meaning: 'it is better to ~ / you should ~',
      formation: 'Verb (た-form / ない-form) + ほうがいいです',
      explanation:
        'Gives gentle advice or recommends an action. Positive advice typically uses the past た-form; negative advice uses the ない-form.',
      jlpt: 'N4',
      weekKey: `${currentWeekKey}-bonus-3`,
      examples: [
        {
          ja: '今日は雨ですから、かさを持って行ったほうがいいです。',
          reading: 'きょうはあめですから、かさをもっていったほうがいいです。',
          en: 'Since it is raining today, you should take an umbrella.',
        },
        {
          ja: '夜はあまりコーヒーを飲まないほうがいいです。',
          reading: 'よるはあまりコーヒーをのまないほうがいいです。',
          en: 'It is better not to drink much coffee at night.',
        },
      ],
      exercises: [
        {
          id: 'ex_hou_1',
          prompt: '明日は早いから、早く（　）ほうがいいです。',
          promptTranslation: 'Tomorrow is early, so you should sleep early.',
          choices: ['寝た', '寝て', '寝ます', '寝るて'],
          correctIndex: 0,
          explanation: 'For positive advice ("you should ~"), use the た-form: 寝たほうがいいです.',
        },
        {
          id: 'ex_hou_2',
          prompt: '駅は遠いので、電車に（　）ほうがいいです。',
          promptTranslation: 'The station is far, so it’s better to take the train.',
          choices: ['乗った', '乗るて', '乗って', '乗ります'],
          correctIndex: 0,
          explanation: '乗る た-form is 乗った → 乗ったほうがいいです.',
        },
        {
          id: 'ex_hou_3',
          prompt: 'ここは静かな部屋ですから、大きい声で（　）ほうがいいです。',
          promptTranslation: 'Since this is a quiet room, it is better not to speak loudly.',
          choices: ['話さない', '話さなかった', '話してない', '話しますない'],
          correctIndex: 0,
          explanation: 'Negative advice uses the plain negative ない-form: 話さないほうがいいです.',
        },
      ],
      completed: false,
    },
  ];
}

const STARTER_READING_TOKENS: PassageToken[] = [
  { surface: '今日', reading: 'きょう', meaning: 'today' },
  { surface: 'は', reading: 'は', meaning: 'topic marker' },
  { surface: '土曜日', reading: 'どようび', meaning: 'Saturday' },
  { surface: 'です', reading: 'です', meaning: 'is' },
  { surface: '。', reading: '', isPunctuation: true },
  { surface: 'いい', reading: 'いい', meaning: 'good' },
  { surface: '天気', reading: 'てんき', meaning: 'weather' },
  { surface: 'です', reading: 'です', meaning: 'is' },
  { surface: 'ね', reading: 'ね', meaning: 'isn’t it?' },
  { surface: '。', reading: '', isPunctuation: true },
  { surface: '私', reading: 'わたし', meaning: 'I' },
  { surface: 'は', reading: 'は', meaning: 'topic marker' },
  { surface: '午前', reading: 'ごぜん', meaning: 'morning / A.M.' },
  { surface: '十時', reading: 'じゅうじ', meaning: '10 o’clock' },
  { surface: 'に', reading: 'に', meaning: 'at (time)' },
  { surface: '電車', reading: 'でんしゃ', meaning: 'train' },
  { surface: 'で', reading: 'で', meaning: 'by (means)' },
  { surface: '東京', reading: 'とうきょう', meaning: 'Tokyo' },
  { surface: '駅', reading: 'えき', meaning: 'station' },
  { surface: 'へ', reading: 'へ', meaning: 'toward' },
  { surface: '行きます', reading: 'いきます', meaning: 'go' },
  { surface: '。', reading: '', isPunctuation: true },
  { surface: '北口', reading: 'きたぐち', meaning: 'North Exit' },
  { surface: 'の', reading: 'の', meaning: 'of / ’s' },
  { surface: '前', reading: 'まえ', meaning: 'in front' },
  { surface: 'で', reading: 'で', meaning: 'at (location of action)' },
  { surface: '田中', reading: 'たなか', meaning: 'Tanaka (surname)' },
  { surface: '先生', reading: 'せんせい', meaning: 'teacher' },
  { surface: 'と', reading: 'と', meaning: 'with' },
  { surface: '会います', reading: 'あいます', meaning: 'meet' },
  { surface: '。', reading: '', isPunctuation: true },
  { surface: '駅', reading: 'えき', meaning: 'station' },
  { surface: 'の', reading: 'の', meaning: '’s' },
  { surface: '小さい', reading: 'ちいさい', meaning: 'small' },
  { surface: '喫茶店', reading: 'きっさてん', meaning: 'coffee shop / cafe' },
  { surface: 'で', reading: 'で', meaning: 'at' },
  { surface: 'コーヒー', reading: 'コーヒー', meaning: 'coffee' },
  { surface: 'を', reading: 'を', meaning: 'object marker' },
  { surface: '飲みながら', reading: 'のみながら', meaning: 'while drinking' },
  { surface: '、', reading: '', isPunctuation: true },
  { surface: '来年', reading: 'らいねん', meaning: 'next year' },
  { surface: 'の', reading: 'の', meaning: '’s' },
  { surface: '日本', reading: 'にほん', meaning: 'Japan' },
  { surface: '旅行', reading: 'りょこう', meaning: 'trip' },
  { surface: 'について', reading: 'について', meaning: 'about' },
  { surface: '話しています', reading: 'はなしています', meaning: 'are talking' },
  { surface: '。', reading: '', isPunctuation: true },
  { surface: 'とても', reading: 'とても', meaning: 'very' },
  { surface: '楽しい', reading: 'たのしい', meaning: 'fun' },
  { surface: '時間', reading: 'じかん', meaning: 'time' },
  { surface: 'です', reading: 'です', meaning: 'is' },
  { surface: '。', reading: '', isPunctuation: true },
];

export function createStarterDailyReading(
  dateKey: string,
  knownKanjiSet: Set<string>
): DailyReadingTask {
  return {
    id: `reading_${dateKey}_seed`,
    dateKey,
    title: 'Meeting at Tokyo Station',
    jlpt: 'N5',
    tokens: sanitizeTokensWithKnownKanji(STARTER_READING_TOKENS, knownKanjiSet),
    englishTranslation:
      'Today is Saturday. It is nice weather, isn’t it? At 10:00 A.M., I go to Tokyo Station by train. In front of the North Exit, I meet Tanaka-sensei. At a small cafe at the station, while drinking coffee, we are talking about next year’s trip to Japan. It is a very fun time.',
    quiz: [
      {
        id: 'rq_1',
        question: 'Where does the speaker meet Tanaka-sensei?',
        choices: [
          'In front of Tokyo Station’s North Exit',
          'At a park behind the school',
          'At Shinjuku Station’s East Exit',
          'Inside Tanaka-sensei’s house',
        ],
        correctIndex: 0,
        explanation: 'The passage says: 東京駅の北口の前で田中先生と会います。',
      },
      {
        id: 'rq_2',
        question: 'How does the speaker go to the station?',
        choices: ['By train', 'By car', 'On foot', 'By bus'],
        correctIndex: 0,
        explanation: '電車で行きます means "I go by train."',
      },
      {
        id: 'rq_3',
        question: 'What are they talking about at the cafe?',
        choices: [
          'Next year’s trip to Japan',
          'Buying a new watch',
          'Tomorrow’s weather forecast',
          'Monday’s homework',
        ],
        correctIndex: 0,
        explanation: '来年の日本旅行について話しています means they are talking about next year’s trip to Japan.',
      },
    ],
    completed: false,
    source: 'seed',
  };
}

export function createStarterDailyListening(dateKey: string): DailyListeningTask {
  return {
    id: `listening_${dateKey}_seed`,
    dateKey,
    title: 'Morning Commute & Lunch Plans',
    jlpt: 'N5',
    isDialogue: true,
    lines: [
      {
        speaker: 'Yamada',
        japanese: 'おはようございます、川口さん。今、渋谷駅ですか。',
        reading: 'おはようございます、かわぐちさん。いま、しぶやえきですか。',
        english: 'Good morning, Kawaguchi-san. Are you at Shibuya Station right now?',
      },
      {
        speaker: 'Kawaguchi',
        japanese: 'はい、そうです。これから電車で東京駅へ行きます。',
        reading: 'はい、そうです。これからでんしゃでとうきょうえきへいきます。',
        english: 'Yes, that’s right. From here I’m going to Tokyo Station by train.',
      },
      {
        speaker: 'Yamada',
        japanese: 'いいですね。昼ご飯はもう決めましたか。',
        reading: 'いいですね。ひるごはんはもうきめましたか。',
        english: 'Nice. Have you decided on lunch yet?',
      },
      {
        speaker: 'Kawaguchi',
        japanese: 'まだです。駅前の新しい店でラーメンを食べたいです。',
        reading: 'まだです。えきまえのあたらしいみせでラーメンをたべたいです。',
        english: 'Not yet. I want to eat ramen at the new shop in front of the station.',
      },
      {
        speaker: 'Yamada',
        japanese: 'いいですね！十二時半に東口で会いましょう。',
        reading: 'いいですね！じゅうにじはんにひがしぐちであいましょう。',
        english: 'Sounds great! Let’s meet at the East Exit at 12:30.',
      },
    ],
    quiz: [
      {
        id: 'lq_1',
        question: 'Where is Kawaguchi right now?',
        choices: ['Shibuya Station', 'Tokyo Station', 'Ueno Station', 'Kyoto Station'],
        correctIndex: 0,
        explanation: 'Yamada asks 今、渋谷駅ですか and Kawaguchi confirms はい、そうです。',
      },
      {
        id: 'lq_2',
        question: 'What does Kawaguchi want to eat for lunch?',
        choices: ['Ramen at a new shop', 'Bread and coffee', 'Sushi with friends', 'Lunch at home'],
        correctIndex: 0,
        explanation: '駅前の新しい店でラーメンを食べたいです。',
      },
      {
        id: 'lq_3',
        question: 'When and where will they meet?',
        choices: [
          '12:30 at the East Exit',
          '12:00 at the North Exit',
          '1:30 at the West Exit',
          '10:00 at the cafe',
        ],
        correctIndex: 0,
        explanation: '十二時半に東口で会いましょう ("Let’s meet at the East Exit at 12:30").',
      },
    ],
    audioSource: 'ios-speech',
    completed: false,
    playCount: 0,
    source: 'seed',
  };
}

export function createStarterWeeklyWriting(weekKey: string): WeeklyWritingTask {
  return {
    id: `writing_${weekKey}_seed`,
    weekKey,
    promptTitle: 'A Day Out & Future Plans',
    promptEn:
      'Write 3–5 sentences in Japanese about what you are doing these days (〜ています) and one thing you want to do this weekend or in Japan (〜たいです).',
    promptJaHint: '例：毎日、日本語を勉強しています。今週末、友達と喫茶店へ行きたいです。',
    targetGrammarIds: ['gram_teiru', 'gram_tai'],
    suggestedWords: ['毎日', '日本語', '駅', '友達', '電車', '喫茶店', '本'],
    jlpt: 'N5',
    source: 'seed',
  };
}

export function createInitialDatabaseState(now = Date.now()): AppDatabaseState {
  const dateKey = getLocalDateKey(new Date(now));
  const weekKey = getLocalIsoWeekKey(new Date(now));
  const words = createSeedWords(now);
  const kanji = createSeedKanji(now);
  const grammar = createSeedGrammar(weekKey);
  const knownKanjiSet = new Set<string>();
  const progress = computeJlptProgress(words, kanji);

  return {
    schemaVersion: 1,
    onboardingCompleted: false,
    streak: 0,
    activeJlpt: progress.activeLevel,
    words,
    kanji,
    nameDrills: SEED_NAME_DRILLS,
    grammar,
    dailyReadings: {
      [dateKey]: createStarterDailyReading(dateKey, knownKanjiSet),
    },
    dailyListenings: {
      [dateKey]: createStarterDailyListening(dateKey),
    },
    weeklyWritings: {
      [weekKey]: createStarterWeeklyWriting(weekKey),
    },
    settings: {
      geminiApiKey: '',
      textModel: 'gemini-3.8-flash',
      ttsModel: 'gemini-3.8-flash-tts',
      ttsVoice: 'Kore',
      showFuriganaDefault: false,
      preferGeminiVoice: true,
    },
  };
}
