import { useEffect, useRef, useState, type RefObject } from "react";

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

type Transcription =
  | { state: "idle" }
  | { state: "working"; message: string }
  | { state: "error"; message: string };

type StorageState = "loading" | "ready" | "read-error" | "saving" | "write-error";

export function PilotComparison({ audio, word, recordingId, recordedAt, studentId, lessonId, pendingWriteRef }: Props) {
  const journalKey = useAdultJournalKey();
  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const [selected, setSelected] = useState<PilotRating | null>(null);
  const [storage, setStorage] = useState<StorageState>("loading");
  const [readAttempt, setReadAttempt] = useState(0);
  const [result, setResult] = useState<Transcription>({ state: "idle" });
  const playback = useRef<HTMLAudioElement>(null);
  const activeRun = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    let active = true;
    pendingWriteRef.current.then(() => readJournalEntry(journalKey, studentId, recordingId)).then((saved) => {
      if (!active) return;
      setEntry(saved);
      setStorage("ready");
    }).catch(() => {
      if (active) setStorage("read-error");
    });
    return () => { active = false; };
  }, [journalKey, studentId, recordingId, readAttempt, pendingWriteRef]);

  useEffect(() => {
    mounted.current = true;
    const url = URL.createObjectURL(audio);
    const player = playback.current;
    if (player) player.src = url;
    return () => {
      mounted.current = false;
      activeRun.current?.abort();
      player?.pause();
      URL.revokeObjectURL(url);
    };
  }, [audio]);

  function persist(next: JournalEntry) {
    setStorage("saving");
    // Queue both writes so a slow blind-rating save cannot replace a transcript.
    const write = pendingWriteRef.current.then(() => saveJournalEntry(journalKey, next));
    const settled = write.then(() => report("ready"), () => report("write-error"));
    pendingWriteRef.current = settled;
    function report(status: StorageState) {
      if (mounted.current && pendingWriteRef.current === settled) setStorage(status);
    }
  }

  async function transcribe() {
    const adultRating = entry?.rating ?? selected;
    if (adultRating === null || activeRun.current) return;
    const controller = new AbortController();
    activeRun.current = controller;
    const updateStatus = (message: string) => {
      if (!controller.signal.aborted) setResult({ state: "working", message });
    };
    try {
      const observation: JournalEntry = entry ?? {
        id: recordingId, recordedAt, studentId, lessonId,
        wordId: word.id, word: word.word, position: word.targetPosition,
        rating: adultRating, tokens: null,
      };
      if (!entry) {
        setEntry(observation);
        persist(observation);
      }

      updateStatus("Подготавливаем модель…");
      const { transcribeRecording } = await import("@/src/modules/speech/pilot/engine");
      if (controller.signal.aborted) return;
      const transcript = await transcribeRecording(audio, updateStatus, controller.signal);
      if (!controller.signal.aborted) {
        const comparison = { ...observation, tokens: transcript };
        setEntry(comparison);
        setResult({ state: "idle" });
        persist(comparison);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setResult({
          state: "error",
          message: error instanceof Error && /[А-Яа-яЁё]/.test(error.message)
            ? error.message
            : "Не удалось запустить модель. Проверьте соединение и попробуйте ещё раз.",
        });
      }
    } finally {
      if (activeRun.current === controller) activeRun.current = null;
    }
  }

  const tokens = entry?.tokens ?? null;
  const approximate = tokens === null ? null : approximateSounds(tokens);

  return (
    <div className={styles.comparison}>
      <p>Прослушайте «{word.word}». Как прозвучал «р» {positionHints[word.targetPosition]}?</p>
      <audio ref={playback} controls controlsList="nodownload" preload="metadata" aria-label={`Запись слова «${word.word}»`} />

      {storage === "loading" && <p role="status">Открываем запись в журнале…</p>}
      {storage === "read-error" && (
        <div>
          <p role="alert">Не удалось прочитать запись в журнале ученика.</p>
          <button type="button" onClick={() => {
            setStorage("loading");
            setReadAttempt((count) => count + 1);
          }}>Повторить чтение</button>
        </div>
      )}
      {!entry && storage === "ready" && (
        <fieldset className={styles.choices}>
          <legend>Ваша оценка до запуска модели</legend>
          {(Object.keys(pilotRatingLabels) as PilotRating[]).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="pilot-rating"
                checked={selected === value}
                onChange={() => setSelected(value)}
              />
              {pilotRatingLabels[value]}
            </label>
          ))}
        </fieldset>
      )}
      {entry && (
        <div className={styles.pair}>
          <div className={styles.output}>
            <strong>Ваша оценка до запуска модели</strong>
            <p>{pilotRatingLabels[entry.rating]}</p>
          </div>
          {tokens !== null && (
            <div className={styles.output} role="status">
              <strong>Модель услышала</strong>
              {tokens.length === 0 ? <p>Модель не выделила звуков. Прослушайте запись ещё раз.</p> : (
                <>
                  {approximate && <p>Примерно русскими буквами<br /><b>{approximate}</b></p>}
                  <span>Фонетические метки модели (IPA)</span>
                  <p className={styles.tokens} lang="und-fonipa">
                    {tokens.map((token, index) => (
                      <span key={index}>{index > 0 && " "}{isPilotRToken(token)
                        ? <mark>{token}</mark>
                        : token}</span>
                    ))}
                  </p>
                  <p>{describePilotPosition(tokens, word.targetPosition)}</p>
                  <p className={styles.downloadNote}>Метки [r] и [ɾ] обозначают дрожащий и одноударный звуки.</p>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {entry && storage === "ready" && (
        <p className={styles.downloadNote} role="status">
          {tokens === null ? "Оценка сохранена в журнале ученика." : "Результат модели сохранён вместе с оценкой."}
        </p>
      )}
      {storage === "saving" && <p role="status">Сохраняем в журнале ученика…</p>}
      {storage === "write-error" && entry && (
        <div>
          <p role="alert">Не удалось сохранить {tokens === null ? "оценку" : "результат модели"}. Повторите сохранение, пока панель открыта.</p>
          <button type="button" onClick={() => persist(entry)}>Повторить сохранение</button>
        </div>
      )}
      {result.state === "working" && <p role="status">{result.message}</p>}
      {result.state === "error" && <p role="alert">{result.message}</p>}
      {!tokens?.length && result.state !== "working" && (storage === "ready" || storage === "write-error") && (
        <div>
          <p className={styles.downloadNote}>
            При первом запуске браузер скачает модель и среду выполнения (около 250 МБ).
            Запись обрабатывается на этом устройстве.
          </p>
          <button
            className={styles.run}
            type="button"
            disabled={selected === null && entry === null}
            onClick={() => void transcribe()}
          >
            {entry === null ? "Зафиксировать оценку и запустить модель" : "Запустить модель"}
          </button>
        </div>
      )}
    </div>
  );
}
