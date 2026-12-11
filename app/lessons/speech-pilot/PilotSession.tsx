"use client";

import Link from "next/link";
import { useState } from "react";

import type { WordExercise } from "@/src/modules/content/types";
import { ExercisePlayer } from "@/src/modules/exercise/components/ExercisePlayer";
import { useStudentsStore } from "@/src/modules/students";
import styles from "../[id]/lesson.module.css";

const title = "Звук «р» в трёх словах";

export function PilotSession({ words }: { words: WordExercise[] }) {
  const { students, isHydrated, error, reload } = useStudentsStore();
  const [choice, setChoice] = useState("");
  const [participant, setParticipant] = useState<{ id: string; name: string } | null>(null);
  const available = students.filter((student) => student.status !== "archived");
  const selected = available.find((student) => student.id === choice);

  if (participant) {
    return (
      <>
        <p className={styles.pilotIntro}>
          Введите код взрослого, чтобы начать. Затем можно скрыть панель и передать экран ребёнку.
          Достаточно нажать на микрофон, сказать слово и сделать паузу. При совпадении картинка оживёт.
          При первом запуске браузер загрузит модель (около 250 МБ).
        </p>
        <ExercisePlayer words={words} lessonTitle={title} studentId={participant.id} childName={participant.name} speechPilot />
      </>
    );
  }

  return (
    <section className={styles.participant}>
      <h1>{title}</h1>
      <p>Выберите, с кем проходит занятие. В журнале этого ученика будут храниться оценки взрослого и результаты модели.</p>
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
          if (selected) setParticipant({ id: selected.id, name: selected.name });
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
          <button type="submit" disabled={!selected}>Начать занятие</button>
        </form>
      )}
    </section>
  );
}
