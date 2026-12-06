export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';

export type ItemStatus = 'unseen' | 'learning' | 'known';

export type SRSGrade = 'again' | 'good' | 'easy';

export interface SRSState {
  box: number;
  nextReviewAt: number;
  reviews: number;
  lapses: number;
  lastReviewedAt?: number;
}

export interface WordSegment {
  text: string;
  reading?: string;
}

export interface WordItem {
  id: string;
  kanjiForm: string;
  kana: string;
  segments: WordSegment[];
  meaning: string;
  pos: string;
  jlpt: JLPTLevel;
  tier?: number;
  status: ItemStatus;
  srs: SRSState;
  exampleJa?: string;
  exampleEn?: string;
  addedAt: number;
  source: 'seed' | 'ai' | 'user';
}

export interface KanjiItem {
  id: string;
  char: string;
  meanings: string[];
  onyomi: string[];
  kunyomi: string[];
  sampleWords: string[];
  jlpt: JLPTLevel;
  tier?: number;
  status: ItemStatus;
  srs: SRSState;
  strokePracticedCount?: number;
  addedAt: number;
  source: 'seed' | 'ai' | 'user';
}

export interface NameExample {
  id: string;
  kanji: string;
  reading: string;
  kind: 'person' | 'station' | 'place';
  english: string;
  requiredKanji: string[];
  jlpt: JLPTLevel;
  distractors?: string[];
  attempts?: number;
  correctCount?: number;
}

export interface GrammarExercise {
  id: string;
  prompt: string;
  promptTranslation?: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

export interface GrammarPoint {
  id: string;
  pattern: string;
  meaning: string;
  formation: string;
  explanation: string;
  jlpt: JLPTLevel;
  weekKey: string;
  examples: { ja: string; reading?: string; en: string }[];
  exercises: GrammarExercise[];
  completed: boolean;
  score?: number;
}

export interface PassageToken {
  surface: string;
  reading: string;
  meaning?: string;
  isPunctuation?: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

export interface DailyReadingTask {
  id: string;
  dateKey: string;
  title: string;
  jlpt: JLPTLevel;
  tokens: PassageToken[];
  englishTranslation: string;
  quiz: QuizQuestion[];
  completed: boolean;
  quizScore?: number;
  userAnswers?: number[];
  source: 'seed' | 'ai';
}

export interface ListeningLine {
  speaker?: string;
  japanese: string;
  reading: string;
  english: string;
}

export interface DailyListeningTask {
  id: string;
  dateKey: string;
  title: string;
  jlpt: JLPTLevel;
  isDialogue: boolean;
  lines: ListeningLine[];
  quiz: QuizQuestion[];
  audioWavDataUrl?: string;
  audioSource: 'gemini-tts' | 'ios-speech';
  speakerVoices?: Record<string, string>;
  completed: boolean;
  quizScore?: number;
  userAnswers?: number[];
  playCount: number;
  source: 'seed' | 'ai';
}

export interface WritingCorrection {
  original: string;
  corrected: string;
  explanation: string;
}

export interface WritingGrade {
  score: number;
  summary: string;
  correctedJapanese: string;
  corrections: WritingCorrection[];
  grammarUsedWell: string[];
  nextTip: string;
  gradedAt: number;
}

export interface WeeklyWritingTask {
  id: string;
  weekKey: string;
  promptTitle: string;
  promptEn: string;
  promptJaHint: string;
  targetGrammarIds: string[];
  suggestedWords: string[];
  jlpt: JLPTLevel;
  submissionText?: string;
  submittedAt?: number;
  grade?: WritingGrade;
  source: 'seed' | 'ai';
}

export interface CalibrationQuestion {
  id: string;
  tier: 1 | 2 | 3 | 4;
  category: 'vocab' | 'kanji' | 'name' | 'grammar';
  prompt: string;
  japanese: string;
  subtext?: string;
  choices: string[];
  correctIndex: number;
  testedWordIds?: string[];
  testedKanjiChars?: string[];
  testedGrammarIds?: string[];
}

export interface CalibrationSummary {
  totalCorrect: number;
  totalQuestions: number;
  knownWordsCount: number;
  knownKanjiCount: number;
  learningCount: number;
  completedAt: number;
}

export interface UserSettings {
  geminiApiKey: string;
  textModel: string;
  ttsModel: string;
  ttsVoice: string;
  showFuriganaDefault: boolean;
  preferGeminiVoice?: boolean;
}

export interface AppDatabaseState {
  schemaVersion: number;
  onboardingCompleted: boolean;
  calibrationSummary?: CalibrationSummary;
  streak: number;
  lastCompletedDate?: string;
  activeJlpt: JLPTLevel;
  lastAiSyncDate?: string;
  lastWeeklySyncWeek?: string;
  words: WordItem[];
  kanji: KanjiItem[];
  nameDrills: NameExample[];
  grammar: GrammarPoint[];
  dailyReadings: Record<string, DailyReadingTask>;
  dailyListenings: Record<string, DailyListeningTask>;
  weeklyWritings: Record<string, WeeklyWritingTask>;
  settings: UserSettings;
}
