import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import type { WordExercise } from "@/src/modules/content/types";
import { approximateSounds } from "@/src/modules/speech/pilot/approximate-sounds";
import {
  pilotRatingLabels,
  readJournalEntry,
  saveJournalEntry,
  type JournalEntry,
  type PilotRating,
} from "@/src/modules/speech/pilot/journal";
import { useAdultJournalKey } from "./AdultPilotGate";
import { describePilotPosition, isPilotRToken } from "./pilot-observation";
import styles from "./PilotComparison.module.css";

const positionHints: Record<WordExercise["targetPosition"], string> = {
  начало: "в начале слова",
  середина: "в середине слова",
  конец: "в конце слова",
};

type Props = {
  audio: Blob;
  word: WordExercise;
  recordingId: string;
  recordedAt: string;
  studentId: string;
  lessonId?: string;
  pendingWriteRef: RefObject<Promise<void>>;
};

type StorageState = "loading" | "ready" | "read-error" | "saving" | "write-error";
type Progress = { state: "working" | "error"; message: string };

export function PilotComparison({ audio, word, recordingId, recordedAt, studentId, lessonId, pendingWriteRef }: Props) {
  const journalKey = useAdultJournalKey();
  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const latest = useRef<JournalEntry | null>(null);
  const [selected, setSelected] = useState<PilotRating | null>(null);
  const [storage, setStorage] = useState<StorageState>("loading");
  const [readAttempt, setReadAttempt] = useState(0);
  const journalReadable = useRef(false);
  const [runAttempt, setRunAttempt] = useState(0);
  const [progress, setProgress] = useState<Progress>({ state: "working", message: "Подготавливаем модель…" });
  const playback = useRef<HTMLAudioElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const url = URL.createObjectURL(audio);
    const player = playback.current;
    if (player) player.src = url;
    return () => {
      mounted.current = false;
      player?.pause();
      URL.revokeObjectURL(url);
    };
  }, [audio]);

  const showEntry = useCallback((next: JournalEntry) => {
    latest.current = next;
    setEntry(next);
  }, []);

  const persist = useCallback((next: JournalEntry) => {
    // When reading fails, keep the transcript on screen until we can merge with the original entry.
    if (!journalReadable.current) return;
    setStorage("saving");
    const write = pendingWriteRef.current.then(() => saveJournalEntry(journalKey, next));
    const settled = write.then(() => report("ready"), () => report("write-error"));
    pendingWriteRef.current = settled;
    function report(status: StorageState) {
      if (mounted.current && pendingWriteRef.current === settled) setStorage(status);
    }
  }, [journalKey, pendingWriteRef]);

  useEffect(() => {
    let active = true;
    const fresh: JournalEntry = {
      id: recordingId, recordedAt, studentId, lessonId,
      wordId: word.id, word: word.word, position: word.targetPosition,
      rating: null, tokens: null,
    };
    pendingWriteRef.current.then(() => readJournalEntry(journalKey, studentId, recordingId)).then((saved) => {
      if (!active) return;
      journalReadable.current = true;
      const next = saved ?? fresh;
      const localTokens = latest.current?.tokens;
      if (next.tokens === null && localTokens != null) {
        const recovered = { ...next, tokens: localTokens };
        showEntry(recovered);
        persist(recovered);
      } else {
        showEntry(next);
        setStorage("ready");
      }
    }).catch(() => {
      if (!active) return;
      if (!latest.current) showEntry(fresh);
      setStorage("read-error");
    });
    return () => { active = false; };
  }, [journalKey, studentId, recordingId, recordedAt, lessonId, word.id, word.word, word.targetPosition,
    readAttempt, pendingWriteRef, showEntry, persist]);

  const needsTranscription = entry !== null && entry.tokens === null;
  useEffect(() => {
    if (!needsTranscription) return;
    const controller = new AbortController();
    const { signal } = controller;

    async function run() {
      try {
        const { transcribeRecording } = await import("@/src/modules/speech/pilot/engine");
        if (signal.aborted) return;
        const tokens = await transcribeRecording(audio, (message) => {
          if (!signal.aborted) setProgress({ state: "working", message });
        }, signal);
        const current = latest.current;
        if (signal.aborted || !current || current.tokens !== null) return;
        const next = { ...current, tokens };
        showEntry(next);
        persist(next);
      } catch (error) {
        if (signal.aborted) return;
        setProgress({
          state: "error",
          message: error instanceof Error && /[А-Яа-яЁё]/.test(error.message)
            ? error.message
            : "Не удалось запустить модель. Проверьте соединение и попробуйте ещё раз.",
        });
      }
    }

    void run();
    return () => controller.abort();
  }, [audio, needsTranscription, runAttempt, showEntry, persist]);

  const tokens = entry?.tokens ?? null;
  const approximate = tokens === null ? null : approximateSounds(tokens);

  useEffect(() => {
    if (tokens !== null) output.current?.scrollIntoView({ block: "nearest" });
  }, [tokens]);

  function submitRating() {
    const current = latest.current;
    if (!current || current.rating !== null || selected === null) return;
    const next: JournalEntry = {
      ...current,
      rating: selected,
      ratingTiming: tokens === null ? "before_result" : "after_result",
    };
    showEntry(next);
    persist(next);
  }

  return (
    <div className={styles.comparison}>
      <div className={styles.output} role="status" ref={output}>
        <h3>{tokens === null ? "Распознавание записи" : "Модель услышала"}</h3>
        {tokens === null ? (
          progress.state === "working" ? (
            <>
              <p>{progress.message}</p>
              <p className={styles.note}>
                Запись обрабатывается на этом устройстве. При первом запуске браузер скачает около 250 МБ.
              </p>
            </>
          ) : (
            <>
              <p role="alert">{progress.message}</p>
              <button type="button" onClick={() => {
                setProgress({ state: "working", message: "Подготавливаем модель…" });
                setRunAttempt((count) => count + 1);
              }}>Повторить распознавание</button>
            </>
          )
        ) : tokens.length === 0 ? (
          <p>Модель не выделила звуков. Прослушайте запись или запишите слово ещё раз.</p>
        ) : (
          <>
            {approximate && (
              <div>
                <p className={styles.label}>Примерно русскими буквами</p>
                <p className={styles.sounds}>{approximate}</p>
              </div>
            )}
            <div>
              <p className={styles.label}>Фонетические метки модели (IPA)</p>
              <p className={styles.tokens} lang="und-fonipa">
                {tokens.map((token, index) => (
                  <span key={index}>{index > 0 && " "}{isPilotRToken(token) ? <mark>{token}</mark> : token}</span>
                ))}
              </p>
            </div>
            <p>{describePilotPosition(tokens, word.targetPosition)}</p>
          </>
        )}
      </div>

      <audio ref={playback} controls controlsList="nodownload" preload="metadata" aria-label={`Запись слова «${word.word}»`} />
      {entry && storage !== "loading" && storage !== "read-error" && (entry.rating === null ? (
        <fieldset className={styles.choices}>
          <legend>Как прозвучал «р» {positionHints[word.targetPosition]} в слове «{word.word}»?</legend>
          <div className={styles.options}>
            {(Object.keys(pilotRatingLabels) as PilotRating[]).map((value) => (
              <label key={value}>
                <input type="radio" name={`pilot-rating-${recordingId}`} checked={selected === value}
                  onChange={() => setSelected(value)} />
                {pilotRatingLabels[value]}
              </label>
            ))}
          </div>
          <button type="button" disabled={selected === null} onClick={submitRating}>Сохранить оценку</button>
        </fieldset>
      ) : (
        <div>
          <strong>Ваша оценка {entry.ratingTiming === "after_result" ? "после" : "до"} результата модели</strong>
          <p>{pilotRatingLabels[entry.rating]}</p>
        </div>
      ))}
      {storage === "read-error" && (
        <div>
          <p role="alert">Не удалось открыть журнал ученика.</p>
          <button type="button" onClick={() => {
            setStorage("loading");
            setReadAttempt((count) => count + 1);
          }}>Повторить чтение</button>
        </div>
      )}
      {storage === "saving" && <p className={styles.note} role="status">Сохраняем в журнале ученика…</p>}
      {storage === "ready" && entry && (tokens !== null || entry.rating !== null) && (
        <p className={styles.note} role="status">
          {tokens === null ? "Оценка сохранена в журнале ученика."
            : entry.rating === null ? "Результат сохранён в журнале ученика." : "Результат и оценка сохранены в журнале ученика."}
        </p>
      )}
      {storage === "write-error" && entry && (
        <div>
          <p role="alert">Не удалось сохранить запись в журнале ученика.</p>
          <button type="button" onClick={() => persist(entry)}>Повторить сохранение</button>
        </div>
      )}
    </div>
  );
}
