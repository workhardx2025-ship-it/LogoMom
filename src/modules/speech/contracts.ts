export const SPEECH_OUTCOMES = [
  "accepted",
  "retry",
  "uncertain",
  "audio_error",
] as const;

export type SpeechOutcome = (typeof SPEECH_OUTCOMES)[number];

export type PronunciationIssue = {
  type: "substitution" | "omission" | "distortion" | "other";
  expected?: string;
  actual?: string;
  confidence: number;
};

export type AudioQuality = "ok" | "missing" | "too_short" | "too_small";

/**
 * The prototype deliberately does not pretend to recognize a child's speech.
 * Numeric scores stay nullable until a validated pronunciation model is connected.
 */
export type SpeechAnalysis = {
  outcome: SpeechOutcome;
  analyzer: "audio-presence-v1" | "manual-simulation-v1";
  recognizedWord: null;
  confidence: null;
  overallScore: null;
  targetPhoneme: {
    phoneme: string;
    score: null;
  };
  issues: PronunciationIssue[];
  message: string;
  diagnostics: {
    prototypeOnly: true;
    pronunciationChecked: false;
    source: "microphone" | "manual_simulation";
    audioBytes: number;
    durationMs: number;
    mimeType: string;
    audioQuality: AudioQuality;
  };
};

export type AnalyzeSpeechInput = {
  expectedWord: string;
  targetPhoneme: string;
  audioBytes: number;
  durationMs: number;
  mimeType: string;
  simulatedOutcome?: SpeechOutcome;
};

export interface SpeechAnalyzer {
  analyze(input: AnalyzeSpeechInput): Promise<SpeechAnalysis>;
}
