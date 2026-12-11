import type { SpeechOutcome } from "@/src/modules/speech/contracts";

export type SessionAttemptOutcome = SpeechOutcome | "skipped" | "adult_accepted";

export type SessionAttempt = {
  id: string;
  lessonId?: string;
  studentId?: string;
  wordId: string;
  word: string;
  createdAt: string;
  outcome: SessionAttemptOutcome;
  source: "microphone" | "manual_simulation" | "adult";
  accepted: boolean;
  score: number | null;
  analyzer: string;
  durationMs: number;
  audioBytes: number;
  note?: string;
  resolvedFrom?: SpeechOutcome;
};

export const SESSION_LOG_STORAGE_KEY = "logomom.prototype.session-attempts";

type SessionAttemptFilters = {
  lessonId?: string;
  studentId?: string;
};

function readSessionAttempts(): SessionAttempt[] {
  if (typeof window === "undefined") return [];

  try {
    const value = JSON.parse(
      window.localStorage.getItem(SESSION_LOG_STORAGE_KEY) ?? "[]",
    ) as unknown;
    return Array.isArray(value) ? (value as SessionAttempt[]) : [];
  } catch {
    return [];
  }
}

export function getSessionAttempts(filters: SessionAttemptFilters = {}): SessionAttempt[] {
  return readSessionAttempts().filter((attempt) => {
    if (filters.lessonId && attempt.lessonId !== filters.lessonId) return false;
    if (filters.studentId && attempt.studentId !== filters.studentId) return false;
    return true;
  });
}

export function appendSessionAttempt(attempt: SessionAttempt): void {
  if (typeof window === "undefined") return;

  try {
    const current = readSessionAttempts().filter((saved) => saved.id !== attempt.id);
    window.localStorage.setItem(
      SESSION_LOG_STORAGE_KEY,
      JSON.stringify([...current, attempt].slice(-500)),
    );
  } catch {
    // Storage can be unavailable in private mode. It must not block an exercise.
  }
}
