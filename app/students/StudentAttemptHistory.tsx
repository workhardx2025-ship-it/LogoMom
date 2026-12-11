import { useEffect, useState } from "react";

import { useAdultJournalKey } from "@/src/modules/exercise/components/AdultPilotGate";
import { describePilotPosition } from "@/src/modules/exercise/components/pilot-observation";
import { approximateSounds } from "@/src/modules/speech/pilot/approximate-sounds";
import {
  comparisonStatus,
  ratingLabelsFor,
  readStudentJournal,
  type JournalEntry,
} from "@/src/modules/speech/pilot/journal";

import styles from "./students.module.css";

const dateTime = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "medium" });
const statusLabels = {
  agree: "Совпадение",
  disagree: "Расхождение",
  inconclusive: "Недостаточно данных для сравнения",
};

function Attempt({ entry }: { entry: JournalEntry }) {
  const status = comparisonStatus(entry);
  const { tokens } = entry;
  const approximate = tokens?.length ? approximateSounds(tokens) : null;
  return (
    <li className={styles.attempt}>
      <div className={styles.attemptHeading}>
        <h5>{entry.word}</h5>
        <time dateTime={entry.recordedAt}>{dateTime.format(new Date(entry.recordedAt))}</time>
      </div>
      <dl className={styles.attemptDetails}>
        {entry.position && <>
          <dt>Позиция звука «р»</dt>
          <dd>{entry.position} слова</dd>
        </>}
        {approximate && (
          <>
            <dt>Примерно русскими буквами</dt>
            <dd>{approximate}</dd>
          </>
        )}
        <dt>Фонетические метки (IPA)</dt>
        <dd>{tokens === null
          ? "Транскрипция не получена."
          : tokens.length ? <span lang="und-fonipa">{tokens.join(" ")}</span> : "Пустая последовательность."}</dd>
        <dt>{entry.position ? "Результат модели" : "Проверка целого слова"}</dt>
        <dd>{tokens === null ? "Результата пока нет." : entry.position ? describePilotPosition(tokens, entry.position)
          : entry.wholeWordMatch === undefined ? "Нет данных о совпадении."
          : entry.wholeWordMatch ? "Фонемы совпали со словом целиком." : "Совпадение не подтверждено."}</dd>
        <dt>Оценка взрослого{entry.rating !== null && (
          entry.ratingTiming === "after_result" ? " после результата модели" : " до результата модели"
        )}</dt>
        <dd>{entry.rating === null ? "Оценка не добавлена." : ratingLabelsFor(entry.position)[entry.rating]}</dd>
        <dt>Сравнение с оценкой взрослого</dt>
        <dd><span className={styles.comparisonStatus} data-status={status}>{statusLabels[status]}</span></dd>
      </dl>
    </li>
  );
}

type HistoryState =
  | { status: "loading" | "error" }
  | { status: "ready"; entries: JournalEntry[] };

export function StudentAttemptHistory({ studentId }: { studentId: string }) {
  const key = useAdultJournalKey();
  const [history, setHistory] = useState<HistoryState>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const [onlyDisagreements, setOnlyDisagreements] = useState(false);

  useEffect(() => {
    let active = true;
    readStudentJournal(key, studentId).then(
      (entries) => { if (active) setHistory({ status: "ready", entries }); },
      () => { if (active) setHistory({ status: "error" }); },
    );
    return () => { active = false; };
  }, [key, studentId, retry]);

  if (history.status === "error") {
    return (
      <div>
        <p role="alert">Не удалось прочитать историю попыток на этом устройстве.</p>
        <button type="button" onClick={() => {
          setHistory({ status: "loading" });
          setRetry((count) => count + 1);
        }}>Попробовать ещё раз</button>
      </div>
    );
  }
  if (history.status !== "ready") return <p role="status">Загружаем историю попыток…</p>;

  const entries = onlyDisagreements
    ? history.entries.filter((entry) => comparisonStatus(entry) === "disagree")
    : history.entries;
  return (
    <>
      <div className={styles.historyToolbar}>
        <h4>История попыток</h4>
        {history.entries.length > 0 && (
          <label>
            <input type="checkbox" checked={onlyDisagreements}
              onChange={(event) => setOnlyDisagreements(event.target.checked)} />
            Только расхождения
          </label>
        )}
      </div>
      {entries.length ? (
        <ol className={styles.attemptList} aria-label="Попытки ученика, сначала новые">
          {entries.map((entry) => <Attempt key={entry.id} entry={entry} />)}
        </ol>
      ) : (
        <p role="status">{onlyDisagreements ? "Расхождений не найдено." : "У этого ученика пока нет сохранённых попыток."}</p>
      )}
    </>
  );
}
