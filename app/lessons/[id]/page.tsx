"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import type { WordExercise } from "@/src/modules/content/types";
import { getWordById } from "@/src/modules/content/word-repository";
import { ExercisePlayer } from "@/src/modules/exercise/components/ExercisePlayer";
import {
  ensureSeedLessons,
  getLessonById,
  markLessonCompleted,
  type LessonPlan,
} from "@/src/modules/lessons";
import {
  ensureSeedStudents,
  getStudentById,
  updateStudent,
  type Student,
} from "@/src/modules/students";

import styles from "./lesson.module.css";

type LoadedLesson = {
  plan: LessonPlan;
  student?: Student;
  words: WordExercise[];
  missingWords: number;
};

function loadLesson(id: string): LoadedLesson | null {
  ensureSeedStudents();
  ensureSeedLessons();

  const plan = getLessonById(id);
  if (!plan) return null;

  const words = plan.wordIds
    .map((wordId) => getWordById(wordId))
    .filter((word): word is WordExercise => Boolean(word));

  return {
    plan,
    student: getStudentById(plan.studentId),
    words,
    missingWords: plan.wordIds.length - words.length,
  };
}

export default function LessonPage() {
  const params = useParams<{ id: string }>();
  const lessonId = params.id;
  const [lesson, setLesson] = useState<LoadedLesson | null | undefined>(undefined);

  useEffect(() => {
    const timer = window.setTimeout(() => setLesson(loadLesson(lessonId)), 0);
    return () => window.clearTimeout(timer);
  }, [lessonId]);

  function handleComplete() {
    const currentPlan = getLessonById(lessonId);
    if (!currentPlan) return;

    const wasAlreadyCompleted = currentPlan.status === "completed";
    const completedPlan = markLessonCompleted(lessonId);
    if (!completedPlan) return;

    const student = getStudentById(completedPlan.studentId);
    if (student && !wasAlreadyCompleted) {
      updateStudent(student.id, {
        completedLessons: student.completedLessons + 1,
        lastLessonAt: new Date().toISOString(),
      });
    }

    setLesson(loadLesson(lessonId));
  }

  if (lesson === undefined) {
    return (
      <main className={styles.page}>
        <div className={styles.loading} role="status">Загружаем урок…</div>
      </main>
    );
  }

  if (lesson === null) {
    return (
      <main className={styles.page}>
        <section className={styles.notFound}>
          <span className={styles.notFoundCode}>404</span>
          <h1>Урок не найден</h1>
          <p>Возможно, он был удалён или создан в другом браузере.</p>
          <Link href="/lessons">Вернуться к урокам</Link>
        </section>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <div className={styles.contextBar}>
        <Link href="/lessons" className={styles.backLink}>← К списку уроков</Link>
        <span className={`${styles.status} ${lesson.plan.status === "completed" ? styles.completed : ""}`}>
          {lesson.plan.status === "completed" ? "Завершён" : "Запланирован"}
        </span>
      </div>

      {lesson.missingWords > 0 && (
        <p className={styles.warning} role="status">
          Несколько слов из урока больше не доступны: {lesson.missingWords}. Остальные можно пройти.
        </p>
      )}

      <ExercisePlayer
        key={lesson.plan.id}
        words={lesson.words}
        childName={lesson.student?.name ?? "Ученик"}
        lessonId={lesson.plan.id}
        studentId={lesson.plan.studentId}
        lessonTitle={lesson.plan.title}
        targetSound={lesson.plan.targetSound.toLocaleUpperCase("ru")}
        mode={lesson.plan.mode}
        evaluationMode={lesson.plan.evaluationMode}
        onComplete={handleComplete}
      />

      <p className={styles.disclaimer}>
        Прототип не ставит диагноз и не заменяет работу со специалистом. Аудиозаписи не сохраняются.
      </p>
    </main>
  );
}
