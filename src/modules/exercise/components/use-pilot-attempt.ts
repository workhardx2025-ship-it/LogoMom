import { useCallback, useEffect, useRef, useState } from "react";

import type { WordExercise } from "@/src/modules/content/types";
import { matchesRussianWord } from "@/src/modules/exercise/russian-word-match";
import type { PilotRunMetrics } from "@/src/modules/speech/pilot/engine";
import { writeLiveJournalEntry, type JournalEntry, type PilotRating } from "@/src/modules/speech/pilot/journal";

export type PilotAttempt = {
  entry: JournalEntry;
  audio: Blob;
  durationMs: number;
  transcription: "working" | "ready" | "error";
  metrics?: PilotRunMetrics;
  message: string;
  storage: "unsaved" | "saving" | "saved" | "error";
};

/** The current recording belongs to the lesson even when the adult closes the private view. */
export function usePilotAttempt(studentId: string, lessonId?: string) {
  const [attempt, setAttempt] = useState<PilotAttempt | null>(null);
  const current = useRef<PilotAttempt | null>(null);
  const controller = useRef<AbortController | null>(null);
  const writingKey = useRef<CryptoKey | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [prewarm, setPrewarm] = useState(false);
  const writeQueue = useRef(Promise.resolve());

  const show = useCallback((next: PilotAttempt | null) => {
    current.current = next;
    setAttempt(next);
  }, []);

  const persist = useCallback((snapshot: PilotAttempt) => {
    const key = writingKey.current;
    if (!key) return;
    const { entry } = snapshot;
    show({ ...snapshot, storage: "saving" });
    const report = (storage: "saved" | "error") => {
      if (current.current?.entry === entry) show({ ...current.current, storage });
    };
    // Ratings and late transcripts are complete snapshots of the same lesson-owned ID.
    // Queue them before allowing another attempt, also when the panel has been locked.
    writeQueue.current = writeQueue.current
      .then(() => writeLiveJournalEntry(key, entry))
      .then(() => report("saved"), () => report("error"));
  }, [show]);

  const unlock = useCallback((key: CryptoKey) => {
    writingKey.current = key;
    setEnabled(true);
    if (!current.current) setPrewarm(true);
    else if (current.current.entry.tokens !== null || current.current.entry.rating !== null) persist(current.current);
  }, [persist]);

  const resetAccess = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    show(null);
    writingKey.current = null;
    setEnabled(false);
    setPrewarm(false);
  }, [show]);

  function clear() {
    controller.current?.abort();
    controller.current = null;
    show(null);
  }

  useEffect(() => () => {
    controller.current?.abort();
    current.current = null;
    writingKey.current = null;
  }, []);

  function start(id: string, word: WordExercise, audio: Blob, recordedAt: string, durationMs: number) {
    clear();
    const entry: JournalEntry = {
      id, studentId, lessonId, wordId: word.id, word: word.word, position: word.targetPosition,
      recordedAt, tokens: null, rating: null,
    };
    const fresh: PilotAttempt = {
      entry, audio, durationMs, transcription: "working", message: "Подготавливаем модель…", storage: "unsaved",
    };
    show(fresh);
    return fresh;
  }

  async function transcribe(snapshot: PilotAttempt) {
    if (current.current?.entry.id !== snapshot.entry.id || current.current.entry.tokens !== null || controller.current !== null) return;
    const run = new AbortController();
    controller.current = run;
    show({ ...current.current, transcription: "working", message: "Подготавливаем модель…" });
    try {
      const { transcribeRecording } = await import("@/src/modules/speech/pilot/engine");
      if (run.signal.aborted) return;
      const { tokens, metrics } = await transcribeRecording(snapshot.audio, (message) => {
        if (!run.signal.aborted && current.current) show({ ...current.current, message });
      }, run.signal);
      if (run.signal.aborted || !current.current) return;
      const { entry } = current.current;
      const next: PilotAttempt = {
        ...current.current, entry: {
          ...entry, tokens,
          wholeWordMatch: entry.position === null ? matchesRussianWord(entry.word, tokens) : undefined,
        }, metrics, transcription: "ready", message: "",
      };
      show(next);
      persist(next);
      return next;
    } catch (error) {
      if (run.signal.aborted || !current.current) return;
      const message = error instanceof Error && /[А-Яа-яЁё]/.test(error.message)
        ? error.message : "Не удалось запустить модель. Проверьте соединение и попробуйте ещё раз.";
      const next: PilotAttempt = { ...current.current, transcription: "error", message };
      show(next);
      return next;
    } finally {
      if (controller.current === run) controller.current = null;
    }
  }

  function rate(rating: PilotRating) {
    const snapshot = current.current;
    if (!snapshot || snapshot.entry.rating !== null || !writingKey.current) return;
    const entry: JournalEntry = {
      ...snapshot.entry, rating, ratingTiming: snapshot.entry.tokens === null ? "before_result" : "after_result",
    };
    persist({ ...snapshot, entry });
  }

  function retrySave() {
    if (current.current) persist(current.current);
  }

  return { attempt, enabled, prewarm, unlock, resetAccess, clear, start, transcribe, rate, retrySave };
}
