"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { getExtendedTestWords, parseTestWords } from "@/src/modules/content/test-word-list";
import type { WordExercise } from "@/src/modules/content/types";
import { getAllWords } from "@/src/modules/content/word-repository";
import { ExercisePlayer } from "@/src/modules/exercise/components/ExercisePlayer";
import { useStudentsStore } from "@/src/modules/students";
import styles from "../[id]/lesson.module.css";

const ready = getAllWords();
const extended = getExtendedTestWords();
const quick = ready.filter((word) => ["ryba", "korova", "topor"].includes(word.id));
const sets = {
  extended: { label: "Расширенный словарь", words: extended },
  ready: { label: "Карточки со звуком «р»", words: ready },
  quick: { label: "Быстрая проба", words: quick },
  custom: { label: "Свои слова", words: [] },
};
type SetName = keyof typeof sets;

export function PilotSession() {
  const { students, isHydrated, error, reload } = useStudentsStore();
  const [choice, setChoice] = useState("");
  const [setName, setSetName] = useState<SetName>("extended");
  const [text, setText] = useState("");
  const [session, setSession] = useState<{ id: string; name: string; words: WordExercise[]; title: string } | null>(null);
  const custom = useMemo(() => parseTestWords(text), [text]);
  const words = setName === "custom" ? custom.words : sets[setName].words;
  const invalid = setName === "custom" && custom.invalid.length > 0;
  const available = students.filter((student) => student.status !== "archived");
  const selected = available.find((student) => student.id === choice);

  if (session) {
    return (
      <>
        <p className={styles.pilotIntro}>
          Введите код взрослого, чтобы начать. Затем можно скрыть панель и передать экран ребёнку.
          Достаточно нажать на микрофон, сказать слово и сделать паузу. При совпадении картинка оживёт.
          При первом запуске браузер загрузит модель (около 250 МБ).
        </p>
        <ExercisePlayer words={session.words} lessonTitle={session.title} studentId={session.id} childName={session.name} speechPilot />
      </>
    );
  }

  return (
    <section className={styles.participant}>
      <h1>Тестовое занятие</h1>
      <p>Выберите ученика и слова. В журнале ученика можно будет сравнить вашу оценку с тем, что услышала модель.</p>
      {!isHydrated ? <p role="status">Загружаем учеников…</p> : error ? (
        <div>
          <p role="alert">{error}</p>
          <button type="button" onClick={reload}>Повторить загрузку</button>
        </div>
      ) : available.length === 0 ? (
        <p>Нет доступных учеников. <Link href="/students">Открыть журнал учеников</Link></p>
      ) : (
        <form onSubmit={(event) => {
          event.preventDefault();
          if (selected && words.length && !invalid) {
            setSession({ id: selected.id, name: selected.name, words, title: sets[setName].label });
          }
        }}>
          <label htmlFor="pilot-student">Ученик</label>
          <select id="pilot-student" value={selected?.id ?? ""} onChange={(event) => setChoice(event.target.value)} required>
            <option value="" disabled>Выберите ученика</option>
            {available.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}{student.age ? ` · возраст ${student.age}` : ""}{student.status === "paused" ? " · на паузе" : ""}
              </option>
            ))}
          </select>
          <label htmlFor="pilot-set">Набор слов</label>
          <select id="pilot-set" value={setName} onChange={(event) => setSetName(event.target.value as SetName)}>
            {(Object.keys(sets) as SetName[]).map((name) => (
              <option key={name} value={name}>{sets[name].label}{name !== "custom" && ` (${sets[name].words.length})`}</option>
            ))}
          </select>
          {setName === "custom" ? (
            <>
              <label htmlFor="pilot-words">Слова для занятия</label>
              <textarea id="pilot-words" rows={3} value={text} placeholder="мама, тигр, самолёт"
                aria-describedby="pilot-word-hint" aria-invalid={invalid}
                onChange={(event) => setText(event.target.value)} />
              <p id="pilot-word-hint">Введите русские слова через запятую, пробел или с новой строки. Порядок сохранится, повторы объединим.</p>
              {invalid && <p role="alert">Исправьте запись русскими буквами: {custom.invalid.join(", ")}.</p>}
            </>
          ) : null}
          {words.length > 0 && (
            <details key={setName}>
              <summary>Слов в занятии: {words.length}</summary>
              <p className={styles.wordPreview}>{words.map((word) => word.word).join(", ")}</p>
            </details>
          )}
          <button type="submit" disabled={!selected || !words.length || invalid}>Начать занятие</button>
        </form>
      )}
    </section>
  );
}
