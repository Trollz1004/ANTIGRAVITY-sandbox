/**
 * The join contract for Mission OS cards. These declarations match
 * src/cards/work/types.ts word-for-word, so the stage builds and type-checks
 * before the work panel lands and binds to the same shapes after merge.
 */
export type JobStatus = 'todo' | 'working' | 'needs-ok' | 'kept' | 'failed' | 'stopped';
export type JobStep = 'asked' | 'plan' | 'make' | 'check' | 'yes';
export type SpeechMood = 'work' | 'stream';
export type ClaudiaFace = 'calm' | 'smug' | 'shock' | 'laugh' | 'rage' | 'flat' | 'rolling' | 'tired';
export type VisemeShape = 'rest' | 'MBP' | 'FV' | 'E' | 'A' | 'O' | 'OO' | 'L' | 'viseme_PP' | 'viseme_FF' | 'viseme_TH' | 'viseme_DD' | 'viseme_kk' | 'viseme_CH' | 'viseme_SS' | 'viseme_nn' | 'viseme_RR' | 'viseme_aa' | 'viseme_E' | 'viseme_I' | 'viseme_O' | 'viseme_U' | 'viseme_sil';

export interface JobEvent {
  id: string;
  title: string;
  status: JobStatus;
  step: JobStep;
  progress: number; // 0 to 1
  started: string | null;
  finished: string | null;
  result: string | null;
  proof: string; // words describing what was actually checked
  error: string | null;
  message: string;
}

export interface SpeechEvent {
  state: 'idle' | 'thinking' | 'speaking' | 'stopped';
  caption: string;
  mood: SpeechMood;
  face: ClaudiaFace;
  plain: boolean; // true when no joke is allowed
  getMouth: (nowMs?: number) => { shape: VisemeShape; weight: number };
}

export interface DraftPromptLine {
  label: string;
  text: string;
}

export interface DraftEvent {
  exactWords: string;
  lines: DraftPromptLine[]; // ordered: Goal, Show or Make, Easy to see, Leave alone, Done when, I guessed
  question: string | null;
  tickets: { leftHand: string; rightHand: string } | null;
  blockedWords: string[]; // flagged by safety check before copy
}
