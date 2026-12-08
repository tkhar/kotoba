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

interface StarterReadingTemplate {
  title: string;
  jlpt: 'N5' | 'N4';
  tokens: PassageToken[];
  englishTranslation: string;
  quiz: Array<{
    id: string;
    question: string;
    choices: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

const STARTER_READING_TEMPLATES: StarterReadingTemplate[] = [
  {
    title: 'Meeting at Tokyo Station',
    jlpt: 'N5',
    tokens: STARTER_READING_TOKENS,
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
        explanation:
          '来年の日本旅行について話しています means they are talking about next year’s trip to Japan.',
      },
    ],
  },
  {
    title: 'A Rainy Afternoon at the Bookstore',
    jlpt: 'N5',
    tokens: [
      { surface: '午後', reading: 'ごご', meaning: 'afternoon' },
      { surface: 'から', reading: 'から', meaning: 'from' },
      { surface: '雨', reading: 'あめ', meaning: 'rain' },
      { surface: 'が', reading: 'が', meaning: 'subject marker' },
      { surface: '降っています', reading: 'ふっています', meaning: 'is falling' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '私', reading: 'わたし', meaning: 'I' },
      { surface: 'は', reading: 'は', meaning: 'topic marker' },
      { surface: '駅前', reading: 'えきまえ', meaning: 'in front of the station' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '大きい', reading: 'おおきい', meaning: 'big' },
      { surface: '本屋', reading: 'ほんや', meaning: 'bookstore' },
      { surface: 'へ', reading: 'へ', meaning: 'to' },
      { surface: '行きました', reading: 'いきました', meaning: 'went' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '中', reading: 'なか', meaning: 'inside' },
      { surface: 'は', reading: 'は', meaning: 'topic marker' },
      { surface: 'とても', reading: 'とても', meaning: 'very' },
      { surface: '静か', reading: 'しずか', meaning: 'quiet' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '日本語', reading: 'にほんご', meaning: 'Japanese language' },
      { surface: 'の', reading: 'の', meaning: 'of' },
      { surface: '新しい', reading: 'あたらしい', meaning: 'new' },
      { surface: '本', reading: 'ほん', meaning: 'book' },
      { surface: 'と', reading: 'と', meaning: 'and' },
      { surface: 'ノート', reading: 'ノート', meaning: 'notebook' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '買いました', reading: 'かいました', meaning: 'bought' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '全部', reading: 'ぜんぶ', meaning: 'altogether' },
      { surface: 'で', reading: 'で', meaning: 'in total' },
      { surface: '千五百円', reading: 'せんごひゃくえん', meaning: '1,500 yen' },
      { surface: 'でした', reading: 'でした', meaning: 'was' },
      { surface: '。', reading: '', isPunctuation: true },
    ],
    englishTranslation:
      'It has been raining since the afternoon. I went to the big bookstore in front of the station. Inside it is very quiet. I bought a new Japanese book and a notebook. Altogether it was 1,500 yen.',
    quiz: [
      {
        id: 'rq_rain_1',
        question: 'What was the weather like in the afternoon?',
        choices: ['Raining', 'Sunny and warm', 'Windy', 'Snowing'],
        correctIndex: 0,
        explanation: '午後から雨が降っています means it has been raining since the afternoon.',
      },
      {
        id: 'rq_rain_2',
        question: 'What did the speaker buy at the bookstore?',
        choices: [
          'A new Japanese book and a notebook',
          'A newspaper and coffee',
          'Two pens and a map',
          'An English dictionary',
        ],
        correctIndex: 0,
        explanation: '日本語の新しい本とノートを買いました。',
      },
      {
        id: 'rq_rain_3',
        question: 'How much did everything cost?',
        choices: ['1,500 yen', '1,000 yen', '500 yen', '2,500 yen'],
        correctIndex: 0,
        explanation: '全部で千五百円でした ("Altogether it was 1,500 yen").',
      },
    ],
  },
  {
    title: 'Lunch Near Shinjuku South Exit',
    jlpt: 'N5',
    tokens: [
      { surface: '今日', reading: 'きょう', meaning: 'today' },
      { surface: 'は', reading: 'は', meaning: 'topic marker' },
      { surface: '水曜日', reading: 'すいようび', meaning: 'Wednesday' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '昼', reading: 'ひる', meaning: 'noon / lunch' },
      { surface: '十二時', reading: 'じゅうにじ', meaning: '12 o’clock' },
      { surface: 'に', reading: 'に', meaning: 'at' },
      { surface: '仕事', reading: 'しごと', meaning: 'work' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '休みます', reading: 'やすみます', meaning: 'take a break' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '友達', reading: 'ともだち', meaning: 'friend' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '山田', reading: 'やまだ', meaning: 'Yamada' },
      { surface: 'さん', reading: 'さん', meaning: 'Mr./Ms.' },
      { surface: 'と', reading: 'と', meaning: 'with' },
      { surface: '新宿', reading: 'しんじゅく', meaning: 'Shinjuku' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '南口', reading: 'みなみぐち', meaning: 'South Exit' },
      { surface: 'で', reading: 'で', meaning: 'at' },
      { surface: '会いました', reading: 'あいました', meaning: 'met' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '安い', reading: 'やすい', meaning: 'inexpensive' },
      { surface: '店', reading: 'みせ', meaning: 'shop / restaurant' },
      { surface: 'に', reading: 'に', meaning: 'into' },
      { surface: '入って', reading: 'はいって', meaning: 'entered and' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: 'おいしい', reading: 'おいしい', meaning: 'delicious' },
      { surface: 'おすし', reading: 'おすし', meaning: 'sushi' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '食べました', reading: 'たべました', meaning: 'ate' },
      { surface: '。', reading: '', isPunctuation: true },
    ],
    englishTranslation:
      'Today is Wednesday. At 12 o’clock noon, I take a break from work. I met my friend Yamada-san at Shinjuku’s South Exit. We entered an inexpensive restaurant and ate delicious sushi.',
    quiz: [
      {
        id: 'rq_lunch_1',
        question: 'Where did the speaker meet Yamada-san?',
        choices: [
          'At Shinjuku South Exit',
          'At Tokyo North Exit',
          'At Ueno West Exit',
          'Inside the office',
        ],
        correctIndex: 0,
        explanation: '新宿の南口で会いました ("We met at Shinjuku’s South Exit").',
      },
      {
        id: 'rq_lunch_2',
        question: 'What kind of restaurant did they go into?',
        choices: [
          'An inexpensive restaurant',
          'An expensive hotel restaurant',
          'A quiet bookstore cafe',
          'A brand new bakery',
        ],
        correctIndex: 0,
        explanation: '安い店に入って means they went into an inexpensive shop/restaurant.',
      },
      {
        id: 'rq_lunch_3',
        question: 'What did they eat?',
        choices: ['Delicious sushi', 'Warm bread', 'Ramen', 'Cake'],
        correctIndex: 0,
        explanation: 'おいしいおすしを食べました ("We ate delicious sushi").',
      },
    ],
  },
  {
    title: 'Planning an Autumn Trip to Kyoto',
    jlpt: 'N4',
    tokens: [
      { surface: '今年', reading: 'ことし', meaning: 'this year' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '秋', reading: 'あき', meaning: 'autumn' },
      { surface: 'に', reading: 'に', meaning: 'in' },
      { surface: '京都', reading: 'きょうと', meaning: 'Kyoto' },
      { surface: 'へ', reading: 'へ', meaning: 'to' },
      { surface: '旅行', reading: 'りょこう', meaning: 'trip' },
      { surface: 'したい', reading: 'したい', meaning: 'want to do' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '昨日', reading: 'きのう', meaning: 'yesterday' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: 'ホテル', reading: 'ホテル', meaning: 'hotel' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '予約', reading: 'よやく', meaning: 'reservation' },
      { surface: 'しました', reading: 'しました', meaning: 'made' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '京都', reading: 'きょうと', meaning: 'Kyoto' },
      { surface: 'には', reading: 'には', meaning: 'in (topic)' },
      { surface: '古い', reading: 'ふるい', meaning: 'old' },
      { surface: 'お寺', reading: 'おてら', meaning: 'temples' },
      { surface: 'と', reading: 'と', meaning: 'and' },
      { surface: '静かな', reading: 'しずかな', meaning: 'quiet' },
      { surface: '町', reading: 'まち', meaning: 'town' },
      { surface: 'が', reading: 'が', meaning: 'subject marker' },
      { surface: '多い', reading: 'おおい', meaning: 'many' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '青い', reading: 'あおい', meaning: 'blue' },
      { surface: '空', reading: 'そら', meaning: 'sky' },
      { surface: 'の', reading: 'の', meaning: 'under' },
      { surface: '下', reading: 'した', meaning: 'under' },
      { surface: 'で', reading: 'で', meaning: 'in' },
      { surface: 'たくさん', reading: 'たくさん', meaning: 'many' },
      { surface: '歩きたい', reading: 'あるきたい', meaning: 'want to walk' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
    ],
    englishTranslation:
      'I want to travel to Kyoto this autumn. Yesterday, I booked a hotel. In Kyoto there are many old temples and quiet towns. Under the blue sky, I want to walk a lot.',
    quiz: [
      {
        id: 'rq_kyoto_1',
        question: 'When does the speaker want to visit Kyoto?',
        choices: ['This autumn', 'Next summer', 'This winter', 'Next month'],
        correctIndex: 0,
        explanation: '今年の秋に京都へ旅行したいです。',
      },
      {
        id: 'rq_kyoto_2',
        question: 'What did the speaker do yesterday?',
        choices: [
          'Booked a hotel',
          'Bought train tickets',
          'Wrote a letter to a friend',
          'Took a walk in the mountains',
        ],
        correctIndex: 0,
        explanation: '昨日、ホテルを予約しました ("Yesterday I reserved a hotel").',
      },
      {
        id: 'rq_kyoto_3',
        question: 'What does the speaker want to do in Kyoto?',
        choices: [
          'Walk a lot under the blue sky',
          'Eat sushi every evening',
          'Visit modern skyscrapers',
          'Drive a car through the city',
        ],
        correctIndex: 0,
        explanation: '青い空の下でたくさん歩きたいです。',
      },
    ],
  },
  {
    title: 'Morning Walk in Ueno Park',
    jlpt: 'N5',
    tokens: [
      { surface: '私', reading: 'わたし', meaning: 'I' },
      { surface: 'は', reading: 'は', meaning: 'topic marker' },
      { surface: '毎朝', reading: 'まいあさ', meaning: 'every morning' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: '六時半', reading: 'ろくじはん', meaning: '6:30' },
      { surface: 'に', reading: 'に', meaning: 'at' },
      { surface: '起きます', reading: 'おきます', meaning: 'wake up' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '朝ご飯', reading: 'あさごはん', meaning: 'breakfast' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '食べてから', reading: 'たべてから', meaning: 'after eating' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: '上野', reading: 'うえの', meaning: 'Ueno' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '公園', reading: 'こうえん', meaning: 'park' },
      { surface: 'を', reading: 'を', meaning: 'through' },
      { surface: '歩きます', reading: 'あるきます', meaning: 'walk' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '木', reading: 'き', meaning: 'trees' },
      { surface: 'が', reading: 'が', meaning: 'subject marker' },
      { surface: 'たくさん', reading: 'たくさん', meaning: 'many' },
      { surface: 'あって', reading: 'あって', meaning: 'there are and' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: 'とても', reading: 'とても', meaning: 'very' },
      { surface: 'きれい', reading: 'きれい', meaning: 'pretty / clean' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: 'ときどき', reading: 'ときどき', meaning: 'sometimes' },
      { surface: '白い', reading: 'しろい', meaning: 'white' },
      { surface: '犬', reading: 'いぬ', meaning: 'dog' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '見ます', reading: 'みます', meaning: 'see' },
      { surface: '。', reading: '', isPunctuation: true },
    ],
    englishTranslation:
      'Every morning, I wake up at 6:30. After eating breakfast, I walk through Ueno Park. There are many trees and it is very pretty. Sometimes I see a white dog.',
    quiz: [
      {
        id: 'rq_ueno_1',
        question: 'What time does the speaker wake up every morning?',
        choices: ['6:30', '7:00', '6:00', '8:30'],
        correctIndex: 0,
        explanation: '毎朝、六時半に起きます ("Every morning I wake up at 6:30").',
      },
      {
        id: 'rq_ueno_2',
        question: 'When does the speaker walk in Ueno Park?',
        choices: [
          'After eating breakfast',
          'Before breakfast',
          'After dinner',
          'During lunch break',
        ],
        correctIndex: 0,
        explanation: '朝ご飯を食べてから、上野の公園を歩きます。',
      },
      {
        id: 'rq_ueno_3',
        question: 'What does the speaker sometimes see in the park?',
        choices: ['A white dog', 'A black cat', 'A red bus', 'A big mountain'],
        correctIndex: 0,
        explanation: 'ときどき白い犬を見ます ("Sometimes I see a white dog").',
      },
    ],
  },
  {
    title: 'Shopping at the Neighborhood Store',
    jlpt: 'N5',
    tokens: [
      { surface: '明日', reading: 'あした', meaning: 'tomorrow' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: '友達', reading: 'ともだち', meaning: 'friend' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '小林', reading: 'こばやし', meaning: 'Kobayashi' },
      { surface: 'さん', reading: 'さん', meaning: 'Mr./Ms.' },
      { surface: 'が', reading: 'が', meaning: 'subject marker' },
      { surface: '家', reading: 'いえ', meaning: 'house' },
      { surface: 'に', reading: 'に', meaning: 'to' },
      { surface: '来ます', reading: 'きます', meaning: 'is coming' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: 'だから', reading: 'だから', meaning: 'therefore' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: '今日', reading: 'きょう', meaning: 'today' },
      { surface: 'スーパー', reading: 'スーパー', meaning: 'supermarket' },
      { surface: 'で', reading: 'で', meaning: 'at' },
      { surface: '食べ物', reading: 'たべもの', meaning: 'food' },
      { surface: 'と', reading: 'と', meaning: 'and' },
      { surface: 'お茶', reading: 'おちゃ', meaning: 'green tea' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '買います', reading: 'かいます', meaning: 'buy' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: 'スーパー', reading: 'スーパー', meaning: 'supermarket' },
      { surface: 'は', reading: 'は', meaning: 'topic marker' },
      { surface: '銀行', reading: 'ぎんこう', meaning: 'bank' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '左', reading: 'ひだり', meaning: 'left' },
      { surface: 'に', reading: 'に', meaning: 'at' },
      { surface: 'あります', reading: 'あります', meaning: 'exists' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: '家', reading: 'いえ', meaning: 'home' },
      { surface: 'から', reading: 'から', meaning: 'from' },
      { surface: '五分', reading: 'ごふん', meaning: '5 minutes' },
      { surface: 'ぐらい', reading: 'ぐらい', meaning: 'about' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
    ],
    englishTranslation:
      'Tomorrow, my friend Kobayashi-san is coming to my house. So today I will buy food and green tea at the supermarket. The supermarket is to the left of the bank. It is about 5 minutes from home.',
    quiz: [
      {
        id: 'rq_shop_1',
        question: 'Who is coming to the speaker’s house tomorrow?',
        choices: ['Kobayashi-san', 'Tanaka-sensei', 'Yamamoto-san', 'Their father'],
        correctIndex: 0,
        explanation: '明日、友達の小林さんが家に来ます。',
      },
      {
        id: 'rq_shop_2',
        question: 'Where is the supermarket located?',
        choices: [
          'To the left of the bank',
          'Behind the university',
          'To the right of the station',
          'In front of the school',
        ],
        correctIndex: 0,
        explanation: 'スーパーは銀行の左にあります ("The supermarket is to the left of the bank").',
      },
      {
        id: 'rq_shop_3',
        question: 'How far is the supermarket from home?',
        choices: ['About 5 minutes', 'About 15 minutes', 'About 30 minutes', '1 hour'],
        correctIndex: 0,
        explanation: '家から五分ぐらいです。',
      },
    ],
  },
  {
    title: 'Sunday Dinner with Family',
    jlpt: 'N5',
    tokens: [
      { surface: '日曜日', reading: 'にちようび', meaning: 'Sunday' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '夜', reading: 'よる', meaning: 'evening / night' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: 'お父さん', reading: 'おとうさん', meaning: 'father' },
      { surface: 'と', reading: 'と', meaning: 'and' },
      { surface: 'お母さん', reading: 'おかあさん', meaning: 'mother' },
      { surface: 'と', reading: 'と', meaning: 'with' },
      { surface: '晩ご飯', reading: 'ばんごはん', meaning: 'dinner' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '食べました', reading: 'たべました', meaning: 'ate' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: 'お母さん', reading: 'おかあさん', meaning: 'mother' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '料理', reading: 'りょうり', meaning: 'cooking' },
      { surface: 'は', reading: 'は', meaning: 'topic marker' },
      { surface: 'とても', reading: 'とても', meaning: 'very' },
      { surface: 'おいしい', reading: 'おいしい', meaning: 'delicious' },
      { surface: 'です', reading: 'です', meaning: 'is' },
      { surface: '。', reading: '', isPunctuation: true },
      { surface: 'ご飯', reading: 'ごはん', meaning: 'meal' },
      { surface: 'の', reading: 'の', meaning: '’s' },
      { surface: '後で', reading: 'あとで', meaning: 'after' },
      { surface: '、', reading: '', isPunctuation: true },
      { surface: 'みんなで', reading: 'みんなで', meaning: 'all together' },
      { surface: 'あたたかい', reading: 'あたたかい', meaning: 'warm' },
      { surface: 'お茶', reading: 'おちゃ', meaning: 'tea' },
      { surface: 'を', reading: 'を', meaning: 'object marker' },
      { surface: '飲みながら', reading: 'のみながら', meaning: 'while drinking' },
      { surface: '話しました', reading: 'はなしました', meaning: 'talked' },
      { surface: '。', reading: '', isPunctuation: true },
    ],
    englishTranslation:
      'On Sunday night, I ate dinner with my father and mother. My mother’s cooking is very delicious. After the meal, we all talked together while drinking warm tea.',
    quiz: [
      {
        id: 'rq_din_1',
        question: 'When did the speaker eat dinner with their parents?',
        choices: ['Sunday night', 'Friday evening', 'Saturday morning', 'Wednesday noon'],
        correctIndex: 0,
        explanation: '日曜日の夜 means Sunday night.',
      },
      {
        id: 'rq_din_2',
        question: 'How was the mother’s cooking?',
        choices: ['Very delicious', 'Too salty', 'A little cold', 'Simple'],
        correctIndex: 0,
        explanation: 'お母さんの料理はとてもおいしいです。',
      },
      {
        id: 'rq_din_3',
        question: 'What did they do after dinner?',
        choices: [
          'Talked while drinking warm tea',
          'Watched a movie at the station',
          'Walked the dog in the rain',
          'Studied kanji together',
        ],
        correctIndex: 0,
        explanation: 'あたたかいお茶を飲みながら話しました。',
      },
    ],
  },
];

interface StarterListeningTemplate {
  title: string;
  jlpt: 'N5' | 'N4';
  isDialogue: boolean;
  lines: Array<{
    speaker: string;
    japanese: string;
    reading: string;
    english: string;
  }>;
  quiz: Array<{
    id: string;
    question: string;
    choices: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

const STARTER_LISTENING_TEMPLATES: StarterListeningTemplate[] = [
  {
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
  },
  {
    title: 'At a Tokyo Bakery Cafe',
    jlpt: 'N5',
    isDialogue: true,
    lines: [
      {
        speaker: 'Clerk',
        japanese: 'いらっしゃいませ。店内で召し上がりますか。',
        reading: 'いらっしゃいませ。てんないでめしあがりますか。',
        english: 'Welcome! Will you be eating inside the cafe?',
      },
      {
        speaker: 'Sato',
        japanese: 'はい。あたたかいコーヒーとパンを二つください。',
        reading: 'はい。あたたかいコーヒーとパンをふたつください。',
        english: 'Yes. A hot coffee and two pieces of bread, please.',
      },
      {
        speaker: 'Clerk',
        japanese: 'かしこまりました。全部で六百五十円です。',
        reading: 'かしこまりました。ぜんぶでろっぴゃくごじゅうえんです。',
        english: 'Certainly. That will be 650 yen altogether.',
      },
      {
        speaker: 'Sato',
        japanese: 'はい、千円です。すみません、トイレはどこですか。',
        reading: 'はい、せんえんです。すみません、トイレはどこですか。',
        english: 'Here is 1,000 yen. Excuse me, where is the restroom?',
      },
      {
        speaker: 'Clerk',
        japanese: '一番後ろの右にございます。お待たせしました。',
        reading: 'いちばんうしろのみぎにございます。おまたせしました。',
        english: 'It is at the very back on the right. Here is your order.',
      },
    ],
    quiz: [
      {
        id: 'lq_cafe_1',
        question: 'What did Sato order?',
        choices: [
          'Hot coffee and two pieces of bread',
          'Iced tea and one cake',
          'Cold water and ramen',
          'Two coffees and sushi',
        ],
        correctIndex: 0,
        explanation: 'あたたかいコーヒーとパンを二つください。',
      },
      {
        id: 'lq_cafe_2',
        question: 'How much was the total bill?',
        choices: ['650 yen', '1,000 yen', '350 yen', '850 yen'],
        correctIndex: 0,
        explanation: '全部で六百五十円です ("650 yen altogether").',
      },
      {
        id: 'lq_cafe_3',
        question: 'Where is the restroom?',
        choices: [
          'At the back on the right',
          'Near the front entrance on the left',
          'Outside the East Exit',
          'Upstairs on the second floor',
        ],
        correctIndex: 0,
        explanation: '一番後ろの右にございます ("At the very back on the right").',
      },
    ],
  },
  {
    title: 'Weekend Mountain Hike Invitation',
    jlpt: 'N5',
    isDialogue: true,
    lines: [
      {
        speaker: 'Kenji',
        japanese: '山本さん、今週の土曜日は休みですか。',
        reading: 'やまもとさん、こんしゅうのどようびはやすみですか。',
        english: 'Yamamoto-san, are you off this Saturday?',
      },
      {
        speaker: 'Yamamoto',
        japanese: 'はい、休みです。どこか行きますか。',
        reading: 'はい、やすみです。どこかいきますか。',
        english: 'Yes, I am off. Are we going somewhere?',
      },
      {
        speaker: 'Kenji',
        japanese: '天気がよかったら、高尾山へ行きたいと思っています。',
        reading: 'てんきがよかったら、たかおさんへいきたいとおもっています。',
        english: 'If the weather is good, I’m thinking of going to Mt. Takao.',
      },
      {
        speaker: 'Yamamoto',
        japanese: 'いいですね！午前八時に新宿駅で会いましょうか。',
        reading: 'いいですね！ごぜんはちじにしんじゅくえきであいましょうか。',
        english: 'Sounds great! Shall we meet at Shinjuku Station at 8:00 A.M.?',
      },
      {
        speaker: 'Kenji',
        japanese: 'わかりました。水と食べ物を持って行きますね。',
        reading: 'わかりました。みずとたべものをもっていきますね。',
        english: 'Got it. I will bring water and food.',
      },
    ],
    quiz: [
      {
        id: 'lq_hike_1',
        question: 'Where does Kenji want to go if the weather is good?',
        choices: ['Mt. Takao', 'Kyoto', 'Ueno Park', 'Shibuya'],
        correctIndex: 0,
        explanation: '天気がよかったら、高尾山へ行きたいと思っています。',
      },
      {
        id: 'lq_hike_2',
        question: 'When and where will they meet?',
        choices: [
          '8:00 A.M. at Shinjuku Station',
          '9:00 A.M. at Tokyo Station',
          '10:30 A.M. at Shinagawa Station',
          '7:30 A.M. at Ueno Park',
        ],
        correctIndex: 0,
        explanation: '午前八時に新宿駅で会いましょうか。',
      },
      {
        id: 'lq_hike_3',
        question: 'What will Kenji bring?',
        choices: [
          'Water and food',
          'An umbrella and a book',
          'Green tea and a camera',
          'Train tickets and coffee',
        ],
        correctIndex: 0,
        explanation: '水と食べ物を持って行きますね。',
      },
    ],
  },
  {
    title: 'Changing Trains at Shinagawa',
    jlpt: 'N4',
    isDialogue: true,
    lines: [
      {
        speaker: 'Traveler',
        japanese: 'すみません、この電車は原宿へ行きますか。',
        reading: 'すみません、このでんしゃははらじゅくへいきますか。',
        english: 'Excuse me, does this train go to Harajuku?',
      },
      {
        speaker: 'StationStaff',
        japanese: 'いいえ、行きません。次の品川駅で乗り換えてください。',
        reading: 'いいえ、いきません。つぎのしながわえきでのりかえてください。',
        english: 'No, it doesn’t. Please transfer at the next station, Shinagawa.',
      },
      {
        speaker: 'Traveler',
        japanese: '何番線ですか。',
        reading: 'なんばんせんですか。',
        english: 'Which platform is it?',
      },
      {
        speaker: 'StationStaff',
        japanese: '二番線の山手線に乗ってください。十分ぐらいかかります。',
        reading: 'にばんせんのやまのてせんにのってください。じゅっぷんぐらいかかります。',
        english: 'Please take the Yamanote Line on Platform 2. It takes about 10 minutes.',
      },
      {
        speaker: 'Traveler',
        japanese: '分かりました。ありがとうございます！',
        reading: 'わかりました。ありがとうございます！',
        english: 'Understood. Thank you very much!',
      },
    ],
    quiz: [
      {
        id: 'lq_train_1',
        question: 'Where does the traveler want to go?',
        choices: ['Harajuku', 'Shinagawa', 'Meguro', 'Kanda'],
        correctIndex: 0,
        explanation: 'The traveler asks この電車は原宿へ行きますか。',
      },
      {
        id: 'lq_train_2',
        question: 'Where should the traveler transfer?',
        choices: [
          'At Shinagawa Station onto Platform 2',
          'At Tokyo Station onto Platform 5',
          'At Shinjuku Station onto Platform 1',
          'They do not need to transfer',
        ],
        correctIndex: 0,
        explanation: '次の品川駅で乗り換えてください。二番線の山手線に乗ってください。',
      },
      {
        id: 'lq_train_3',
        question: 'About how long will the ride take?',
        choices: ['About 10 minutes', 'About 30 minutes', 'About 5 minutes', 'About 1 hour'],
        correctIndex: 0,
        explanation: '十分ぐらいかかります ("It takes about 10 minutes").',
      },
    ],
  },
  {
    title: 'After-Work Japanese Study Group',
    jlpt: 'N4',
    isDialogue: true,
    lines: [
      {
        speaker: 'Aoki',
        japanese: '森田さん、仕事が終わってから何をしますか。',
        reading: 'もりたさん、しごとがおわってからなにをしますか。',
        english: 'Morita-san, what will you do after work finishes?',
      },
      {
        speaker: 'Morita',
        japanese: '駅前の図書館で漢字の勉強をするつもりです。',
        reading: 'えきまえのとしょかんでかんじのべんきょうをするつもりです。',
        english: 'I plan to study kanji at the library in front of the station.',
      },
      {
        speaker: 'Aoki',
        japanese: '毎日頑張っていますね。私も一緒に行ってもいいですか。',
        reading: 'まいにちがんばっていますね。わたしもいっしょにいってもいいですか。',
        english: 'You work hard every day! May I come along too?',
      },
      {
        speaker: 'Morita',
        japanese: 'もちろんです。六時ごろ図書館の入口で待ちましょう。',
        reading: 'もちろんです。ろくじごろとしょかんのいりぐちでまちましょう。',
        english: 'Of course. Let’s wait at the library entrance around 6 o’clock.',
      },
    ],
    quiz: [
      {
        id: 'lq_study_1',
        question: 'What does Morita plan to do after work?',
        choices: [
          'Study kanji at the library',
          'Go shopping at a supermarket',
          'Have dinner with family',
          'Watch a movie at home',
        ],
        correctIndex: 0,
        explanation: '駅前の図書館で漢字の勉強をするつもりです。',
      },
      {
        id: 'lq_study_2',
        question: 'What does Aoki ask?',
        choices: [
          'If they can go together',
          'What time the train leaves',
          'To borrow a Japanese dictionary',
          'Where the cafe is',
        ],
        correctIndex: 0,
        explanation: '私も一緒に行ってもいいですか ("May I go together too?").',
      },
      {
        id: 'lq_study_3',
        question: 'Where will they meet at around 6:00?',
        choices: [
          'At the library entrance',
          'At the North Exit',
          'In front of the bank',
          'Inside the office',
        ],
        correctIndex: 0,
        explanation: '六時ごろ図書館の入口で待ちましょう。',
      },
    ],
  },
  {
    title: 'Checking Tomorrow’s Weather Forecast',
    jlpt: 'N5',
    isDialogue: true,
    lines: [
      {
        speaker: 'Miki',
        japanese: '明日の天気はどうですか。',
        reading: 'あしたのてんきはどうですか。',
        english: 'How is tomorrow’s weather?',
      },
      {
        speaker: 'Takeshi',
        japanese: '朝は晴れますが、午後から雨が降るそうです。',
        reading: 'あさははれますが、ごごからあめがふるそうです。',
        english: 'Morning will be sunny, but I heard it will rain from the afternoon.',
      },
      {
        speaker: 'Miki',
        japanese: 'そうですか。じゃ、かさを忘れないほうがいいですね。',
        reading: 'そうですか。じゃ、かさをわすれないほうがいいですね。',
        english: 'Is that so? Then it’s better not to forget an umbrella.',
      },
      {
        speaker: 'Takeshi',
        japanese: 'ええ。夜も少し寒くなりますから、気をつけてください。',
        reading: 'ええ。よるもすこしさむくなりますから、きをつけてください。',
        english: 'Yes. It will also get a little cold at night, so please take care.',
      },
    ],
    quiz: [
      {
        id: 'lq_wx_1',
        question: 'When is it expected to rain tomorrow?',
        choices: [
          'From the afternoon',
          'Early in the morning',
          'Only at midnight',
          'It will stay sunny all day',
        ],
        correctIndex: 0,
        explanation: '午後から雨が降るそうです ("I heard it will rain from the afternoon").',
      },
      {
        id: 'lq_wx_2',
        question: 'What does Miki say is better not to forget?',
        choices: ['An umbrella', 'A watch', 'Train pass', 'Sunglasses'],
        correctIndex: 0,
        explanation: 'かさを忘れないほうがいいですね。',
      },
      {
        id: 'lq_wx_3',
        question: 'What else does Takeshi mention about tomorrow night?',
        choices: [
          'It will get a little cold',
          'Trains will stop early',
          'There will be strong wind',
          'They have a dinner party',
        ],
        correctIndex: 0,
        explanation: '夜も少し寒くなりますから ("Since it gets a little cold at night too").',
      },
    ],
  },
  {
    title: 'Asking for Directions in Nakano',
    jlpt: 'N4',
    isDialogue: true,
    lines: [
      {
        speaker: 'Visitor',
        japanese: 'すみません、中野の郵便局はどこですか。',
        reading: 'すみません、なかののゆうびんきょくはどこですか。',
        english: 'Excuse me, where is the Nakano post office?',
      },
      {
        speaker: 'Local',
        japanese: 'この道をまっすぐ行って、二つ目の角を左に曲がってください。',
        reading: 'このみちをまっすぐいって、ふたつめのかどをひだりにまがってください。',
        english: 'Go straight down this road and turn left at the second corner.',
      },
      {
        speaker: 'Visitor',
        japanese: '二つ目を左ですね。駅からは遠いですか。',
        reading: 'ふたつめをひだりですね。えきからはとおいですか。',
        english: 'Left at the second corner, got it. Is it far from the station?',
      },
      {
        speaker: 'Local',
        japanese: 'いいえ、歩いて三分ぐらいです。大きい白い建物の前ですよ。',
        reading: 'いいえ、あるいてさんぷんぐらいです。おおきいしろいたてもののまえですよ。',
        english: 'No, it’s about a 3-minute walk. It’s right in front of a big white building.',
      },
    ],
    quiz: [
      {
        id: 'lq_dir_1',
        question: 'What place is the visitor looking for?',
        choices: ['The post office', 'The bank', 'The train station', 'A bookstore'],
        correctIndex: 0,
        explanation: '中野の郵便局はどこですか ("Where is the Nakano post office?").',
      },
      {
        id: 'lq_dir_2',
        question: 'Which way should the visitor turn at the second corner?',
        choices: ['Left', 'Right', 'Go straight past it', 'Turn around'],
        correctIndex: 0,
        explanation: '二つ目の角を左に曲がってください。',
      },
      {
        id: 'lq_dir_3',
        question: 'How long is the walk and what landmark is nearby?',
        choices: [
          'About 3 minutes, in front of a big white building',
          'About 15 minutes, behind a black temple',
          'About 10 minutes, next to a small river',
          'About 5 minutes, inside the North Exit',
        ],
        correctIndex: 0,
        explanation: '歩いて三分ぐらいです。大きい白い建物の前ですよ。',
      },
    ],
  },
];

function dateKeyToDayNumber(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return 0;
  }
  return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86_400_000);
}

export function createStarterDailyReading(
  dateKey: string,
  knownKanjiSet: Set<string>,
  usedTitles: string[] = []
): DailyReadingTask {
  const dayNum = Math.abs(dateKeyToDayNumber(dateKey));
  const usedSet = new Set(usedTitles);
  const startIdx = dayNum % STARTER_READING_TEMPLATES.length;

  let chosen = STARTER_READING_TEMPLATES[startIdx];
  if (usedSet.size > 0) {
    for (let offset = 0; offset < STARTER_READING_TEMPLATES.length; offset++) {
      const candidate =
        STARTER_READING_TEMPLATES[
          (startIdx + offset) % STARTER_READING_TEMPLATES.length
        ];
      if (!usedSet.has(candidate.title)) {
        chosen = candidate;
        break;
      }
    }
  }

  return {
    id: `reading_${dateKey}_seed`,
    dateKey,
    title: chosen.title,
    jlpt: chosen.jlpt,
    tokens: sanitizeTokensWithKnownKanji(chosen.tokens, knownKanjiSet),
    englishTranslation: chosen.englishTranslation,
    quiz: chosen.quiz,
    completed: false,
    source: 'seed',
  };
}

export function createStarterDailyListening(
  dateKey: string,
  usedTitles: string[] = []
): DailyListeningTask {
  const dayNum = Math.abs(dateKeyToDayNumber(dateKey));
  const usedSet = new Set(usedTitles);
  const startIdx = dayNum % STARTER_LISTENING_TEMPLATES.length;

  let chosen = STARTER_LISTENING_TEMPLATES[startIdx];
  if (usedSet.size > 0) {
    for (let offset = 0; offset < STARTER_LISTENING_TEMPLATES.length; offset++) {
      const candidate =
        STARTER_LISTENING_TEMPLATES[
          (startIdx + offset) % STARTER_LISTENING_TEMPLATES.length
        ];
      if (!usedSet.has(candidate.title)) {
        chosen = candidate;
        break;
      }
    }
  }

  return {
    id: `listening_${dateKey}_seed`,
    dateKey,
    title: chosen.title,
    jlpt: chosen.jlpt,
    isDialogue: chosen.isDialogue,
    lines: chosen.lines,
    quiz: chosen.quiz,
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
