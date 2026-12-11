import { useEffect, useRef, useState } from "react";

import type { WordExercise } from "@/src/modules/content/types";
import { runtimeLabel, secondsLabel } from "@/src/modules/speech/pilot/runtime-labels";
import { approximateSounds } from "@/src/modules/speech/pilot/approximate-sounds";
import { ratingLabelsFor, type PilotRating } from "@/src/modules/speech/pilot/journal";
import { describePilotPosition, isPilotRToken } from "./pilot-observation";
import type { PilotAttempt } from "./use-pilot-attempt";
import styles from "./PilotComparison.module.css";

const positionHints: Record<NonNullable<WordExercise["targetPosition"]>, string> = {
  начало: "в начале слова",
  середина: "в середине слова",
  конец: "в конце слова",
};

type Props = {
  attempt: PilotAttempt;
  showOutput: boolean;
  onRate: (rating: PilotRating) => void;
  onRetrySave: () => void;
  onRetryTranscription?: () => void;
};

export function PilotComparison({ attempt, showOutput, onRate, onRetrySave, onRetryTranscription }: Props) {
  const { audio, entry, transcription, message, storage } = attempt;
  const { tokens } = entry;
  const ratingLabels = ratingLabelsFor(entry.position);
  const [selected, setSelected] = useState<PilotRating | null>(null);
  const playback = useRef<HTMLAudioElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const approximate = tokens === null ? null : approximateSounds(tokens);

  useEffect(() => {
    const url = URL.createObjectURL(audio);
    const player = playback.current;
    if (player) player.src = url;
    return () => {
      player?.pause();
      URL.revokeObjectURL(url);
    };
  }, [audio]);

  useEffect(() => {
    if (showOutput && tokens !== null && !document.activeElement?.closest("form, fieldset")) {
      output.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [showOutput, tokens]);

  return (
    <div className={styles.comparison}>
      <div className={styles.output} role="status" ref={output}>
        <p className={styles.label}>Запись слова «{entry.word}»</p>
        <h3>{tokens === null ? "Распознавание записи" : "Модель услышала"}</h3>
        {tokens === null ? (
          transcription === "working" ? (
            <>
              <p>{message}</p>
              <p className={styles.note}>
                Запись обрабатывается на этом устройстве. При первом запуске браузер скачает около 250 МБ.
              </p>
            </>
          ) : (
            <>
              <p role="alert">{message}</p>
              {onRetryTranscription && (
                <button type="button" onClick={onRetryTranscription}>Повторить распознавание</button>
              )}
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
                  <span key={index}>{index > 0 && " "}{entry.position && isPilotRToken(token) ? <mark>{token}</mark> : token}</span>
                ))}
              </p>
            </div>
            <p>{entry.position ? describePilotPosition(tokens, entry.position)
              : entry.wholeWordMatch ? "Фонемы совпали со словом целиком."
              : "Автоматическая проверка не подтвердила совпадение. Прослушайте запись."}</p>
          </>
        )}
        {attempt.metrics && (
          <p className={styles.note}>
            {runtimeLabel(attempt.metrics)} · Обработка моделью {secondsLabel(attempt.metrics.inferenceMs)}
          </p>
        )}
      </div>

      <audio ref={playback} controls controlsList="nodownload" preload="metadata" aria-label={`Запись слова «${entry.word}»`} />
      {entry.rating === null ? (
        <fieldset className={styles.choices}>
          <legend>{entry.position ? `Как прозвучал «р» ${positionHints[entry.position]} в слове «${entry.word}»?` : `Как прозвучало слово «${entry.word}»?`}</legend>
          <div className={styles.options}>
            {(Object.keys(ratingLabels) as PilotRating[]).map((value) => (
              <label key={value}>
                <input type="radio" name={`pilot-rating-${entry.id}`} checked={selected === value}
                  onChange={() => setSelected(value)} />
                {ratingLabels[value]}
              </label>
            ))}
          </div>
          <button type="button" disabled={selected === null} onClick={() => selected && onRate(selected)}>Сохранить оценку</button>
        </fieldset>
      ) : (
        <div>
          <strong>Ваша оценка {entry.ratingTiming === "after_result" ? "после" : "до"} результата модели</strong>
          <p>{ratingLabels[entry.rating]}</p>
        </div>
      )}
      {storage === "saving" && <p className={styles.note} role="status">Сохраняем в журнале ученика…</p>}
      {storage === "saved" && (
        <p className={styles.note} role="status">
          {tokens === null ? "Оценка сохранена в журнале ученика."
            : entry.rating === null ? "Результат сохранён в журнале ученика." : "Результат и оценка сохранены в журнале ученика."}
        </p>
      )}
      {storage === "error" && (
        <div>
          <p role="alert">Не удалось сохранить запись в журнале ученика.</p>
          <button type="button" onClick={onRetrySave}>Повторить сохранение</button>
        </div>
      )}
    </div>
  );
}
