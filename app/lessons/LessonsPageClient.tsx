"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getLessons } from "@/src/modules/lessons";
import type { LessonPlan } from "@/src/modules/lessons";
import { getStudents } from "@/src/modules/students";
import type { Student } from "@/src/modules/students";
import styles from "./lessons.module.css";

type LessonsData = {
  lessons: LessonPlan[];
  students: Student[];
};

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "дата не указана" : dateFormatter.format(date);
}

function getModeLabel(mode: LessonPlan["mode"]): string {
  return mode === "repeat" ? "Послушай и повтори" : "Прочитай слово";
}

function getEvaluationLabel(mode: LessonPlan["evaluationMode"]): string {
  return mode === "target_only" ? "проверяем звук" : "проверяем всё слово";
}

function getStudentInitial(name: string): string {
  return name.trim().slice(0, 1).toLocaleUpperCase("ru") || "У";
}

export function LessonsPageClient() {
  const [data, setData] = useState<LessonsData | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const hydrationTask = window.setTimeout(() => {
      try {
        const lessons = [...getLessons()].sort(
          (left, right) => new Date(right.updatedAt).valueOf() - new Date(left.updatedAt).valueOf(),
        );

        setData({ lessons, students: getStudents() });
      } catch {
        setData({ lessons: [], students: [] });
        setLoadError("Не удалось прочитать уроки из памяти этого браузера.");
      }
    }, 0);

    return () => window.clearTimeout(hydrationTask);
  }, []);

  const studentsById = useMemo(
    () => new Map(data?.students.map((student) => [student.id, student]) ?? []),
    [data?.students],
  );

  const counts = useMemo(() => {
    const lessons = data?.lessons ?? [];
    return {
      total: lessons.length,
      planned: lessons.filter((lesson) => lesson.status === "planned").length,
      completed: lessons.filter((lesson) => lesson.status === "completed").length,
    };
  }, [data?.lessons]);

  return (
    <main className={styles.page}>
      <section className={styles.heading} aria-labelledby="lessons-title">
        <div>
          <p className={styles.eyebrow}>Рабочее пространство</p>
          <h1 id="lessons-title">Уроки</h1>
          <p className={styles.lead}>
            Подготовленные занятия хранятся на этом устройстве. Откройте урок или соберите
            новый набор слов для ученика.
          </p>
        </div>
        <Link className={styles.createButton} href="/lessons/new">
          <span aria-hidden="true">＋</span> Создать урок
        </Link>
      </section>

      <p className={styles.pilotLink}>
        <Link href="/lessons/speech-pilot">Пробное занятие со звуком «р» →</Link>
        <span>Скажи «рыба», «корова» или «топор», когда увидишь это слово, и открой его картинку.</span>
      </p>

      {data && data.lessons.length > 0 && (
        <section className={styles.summary} aria-label="Сводка по урокам">
          <div>
            <span>Всего</span>
            <strong>{counts.total}</strong>
          </div>
          <div>
            <span>Запланировано</span>
            <strong>{counts.planned}</strong>
          </div>
          <div>
            <span>Завершено</span>
            <strong>{counts.completed}</strong>
          </div>
        </section>
      )}

      {data === null ? (
        <section className={styles.loading} aria-busy="true" aria-live="polite">
          <span>Загружаем уроки…</span>
          <div className={styles.loadingGrid} aria-hidden="true">
            <i />
            <i />
          </div>
        </section>
      ) : data.lessons.length === 0 ? (
        <section className={styles.emptyState}>
          <span className={styles.emptyMark} aria-hidden="true">Р</span>
          <p className={styles.emptyKicker}>{loadError ? "Локальные данные недоступны" : "Первый шаг"}</p>
          <h2>{loadError || "Здесь появятся подготовленные уроки"}</h2>
          <p>
            {loadError
              ? "Обновите страницу. Если ошибка повторится, проверьте доступ браузера к локальному хранилищу."
              : "Выберите ученика, настройте проверку и добавьте от 6 до 12 слов."}
          </p>
          {!loadError && (
            <Link href="/lessons/new">Создать первый урок <span aria-hidden="true">→</span></Link>
          )}
        </section>
      ) : (
        <section className={styles.lessonSection} aria-labelledby="lesson-list-title">
          <div className={styles.listHeading}>
            <h2 id="lesson-list-title">Все занятия</h2>
            <span>{counts.total} {counts.total === 1 ? "урок" : "урока"}</span>
          </div>

          <div className={styles.lessonGrid}>
            {data.lessons.map((lesson) => {
              const student = studentsById.get(lesson.studentId);
              const studentName = student?.name ?? "Профиль недоступен";
              const isCompleted = lesson.status === "completed";

              return (
                <article className={styles.lessonCard} data-completed={isCompleted} key={lesson.id}>
                  <div className={styles.cardTopline}>
                    <span className={styles.soundBadge}>/{lesson.targetSound.toLocaleUpperCase("ru")}/</span>
                    <span className={styles.statusBadge}>
                      <i aria-hidden="true" />
                      {isCompleted ? "Завершён" : "Запланирован"}
                    </span>
                  </div>

                  <h3>{lesson.title}</h3>

                  <div className={styles.studentRow}>
                    <span className={styles.avatar} aria-hidden="true">{getStudentInitial(studentName)}</span>
                    <span>
                      <small>Ученик</small>
                      <strong>{studentName}</strong>
                    </span>
                  </div>

                  <dl className={styles.lessonFacts}>
                    <div>
                      <dt>Режим</dt>
                      <dd>
                        {getModeLabel(lesson.mode)}
                        <small>{getEvaluationLabel(lesson.evaluationMode)}</small>
                      </dd>
                    </div>
                    <div>
                      <dt>Слова</dt>
                      <dd>{lesson.wordIds.length}</dd>
                    </div>
                    <div>
                      <dt>Создан</dt>
                      <dd>{formatDate(lesson.createdAt)}</dd>
                    </div>
                    <div>
                      <dt>{isCompleted ? "Завершён" : "Обновлён"}</dt>
                      <dd>{formatDate(lesson.updatedAt)}</dd>
                    </div>
                  </dl>

                  <Link className={styles.openButton} href={`/lessons/${lesson.id}`}>
                    {isCompleted ? "Пройти снова" : "Открыть урок"}
                    <span aria-hidden="true">→</span>
                  </Link>
                </article>
              );
            })}

            <Link className={styles.newLessonCard} href="/lessons/new">
              <span aria-hidden="true">＋</span>
              <strong>Новый урок</strong>
              <small>Собрать другой набор слов</small>
            </Link>
          </div>
        </section>
      )}

      <p className={styles.storageNote}>
        В прототипе профили и результаты остаются только в памяти этого браузера.
      </p>
    </main>
  );
}
