import { useEffect, useRef, useState } from "react";

import type { WordExercise } from "@/src/modules/content/types";

import { describePilotPosition, isPilotRToken } from "./pilot-observation";
import styles from "./PilotComparison.module.css";

const ratings = {
  clear: "Слышу чёткий «р»",
  repeat: "Стоит повторить",
  unsure: "Затрудняюсь оценить",
};

export type PilotRating = keyof typeof ratings;

const positionHints: Record<WordExercise["targetPosition"], string> = {
  начало: "в начале слова",
  середина: "в середине слова",
  конец: "в конце слова",
};

type Props = {
  audio: Blob;
  word: WordExercise;
  rating: PilotRating | null;
  tokens: string[] | null;
  onCommit: (rating: PilotRating) => void;
  onTranscription: (tokens: string[]) => void;
};

type Transcription =
  | { state: "idle" }
  | { state: "working"; message: string }
  | { state: "error"; message: string };

export function PilotComparison({ audio, word, rating, tokens, onCommit, onTranscription }: Props) {
  const [selected, setSelected] = useState<PilotRating | null>(rating);
  const [result, setResult] = useState<Transcription>({ state: "idle" });
  const playback = useRef<HTMLAudioElement>(null);
  const activeRun = useRef<AbortController | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(audio);
    const player = playback.current;
    if (player) player.src = url;
    return () => {
      activeRun.current?.abort();
      player?.pause();
      URL.revokeObjectURL(url);
    };
  }, [audio]);

  async function transcribe() {
    const adultRating = rating ?? selected;
    if (adultRating === null || activeRun.current) return;
    if (rating === null) onCommit(adultRating);

    const controller = new AbortController();
    activeRun.current = controller;
    const updateStatus = (message: string) => {
      if (!controller.signal.aborted) setResult({ state: "working", message });
    };
    updateStatus("Подготавливаем модель…");
    try {
      const { transcribeRecording } = await import("@/src/modules/speech/pilot/engine");
      if (controller.signal.aborted) return;
      const transcript = await transcribeRecording(audio, updateStatus, controller.signal);
      if (!controller.signal.aborted) {
        onTranscription(transcript);
        setResult({ state: "idle" });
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

  const empty = result.state === "idle" && tokens?.length === 0;
  const hasTokens = tokens !== null && tokens.length > 0;

  return (
    <div className={styles.comparison}>
      <p>Прослушайте «{word.word}». Как прозвучал «р» {positionHints[word.targetPosition]}?</p>
      <audio ref={playback} controls controlsList="nodownload" preload="metadata" aria-label={`Запись слова «${word.word}»`} />

      {rating === null ? (
        <fieldset className={styles.choices}>
          <legend>Ваша оценка до запуска модели</legend>
          {(Object.keys(ratings) as PilotRating[]).map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="pilot-rating"
                checked={selected === value}
                onChange={() => setSelected(value)}
              />
              {ratings[value]}
            </label>
          ))}
        </fieldset>
      ) : (
        <p><strong>Ваша оценка до запуска модели</strong><br />{ratings[rating]}</p>
      )}

      {result.state === "working" && <p role="status">{result.message}</p>}
      {result.state === "error" && <p role="alert">{result.message}</p>}
      {empty && (
        <p role="status">
          Модель не выделила звуков. Прослушайте запись. Если слово слышно плохо,
          закройте панель и запишите его ещё раз.
        </p>
      )}
      {hasTokens && (
        <div className={styles.output} role="status">
          <strong>{describePilotPosition(tokens, word.targetPosition)}</strong>
          <span>Фонетические метки модели (IPA)</span>
          <p className={styles.tokens} lang="und-fonipa">
            {tokens.map((token, index) => (
              <span key={index}>{index > 0 && " "}{isPilotRToken(token)
                ? <mark>{token}</mark>
                : token}</span>
            ))}
          </p>
          <p>
            Метки [r] и [ɾ] обозначают дрожащий и одноударный звуки. Если результат расходится
            с вашей оценкой, прослушайте запись ещё раз.
          </p>
        </div>
      )}
      {!hasTokens && result.state !== "working" && (
        <div>
          <p className={styles.downloadNote}>
            При первом запуске браузер скачает модель и среду выполнения (около 250 МБ).
            Запись обрабатывается на этом устройстве.
          </p>
          <button
            className={styles.run}
            type="button"
            disabled={selected === null && rating === null}
            onClick={transcribe}
          >
            {rating === null ? "Зафиксировать оценку и запустить модель" : "Запустить модель ещё раз"}
          </button>
        </div>
      )}
    </div>
  );
}
