"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { getPrototypeWords } from "@/src/modules/content/word-repository";
import type { WordExercise } from "@/src/modules/content/types";
import { createLesson, ensureSeedLessons } from "@/src/modules/lessons";
import type { LessonEvaluationMode, LessonMode } from "@/src/modules/lessons";
import { useStudentsStore } from "@/src/modules/students";
import styles from "./new-lesson.module.css";

const MIN_WORDS = 6;
const MAX_WORDS = 12;
const allWords = getPrototypeWords(100).filter((word) => word.targetPhoneme === "р");

type LessonBuilderProps = {
  initialStudentId?: string;
};

type PositionFilter = "all" | WordExercise["targetPosition"];

function getSelectionHint(count: number): string {
  if (count < MIN_WORDS) {
    return `Выберите ещё ${MIN_WORDS - count}`;
  }

  if (count === MAX_WORDS) {
    return "Набор заполнен";
  }

  return "Можно создать урок";
}

export function LessonBuilder({ initialStudentId = "" }: LessonBuilderProps) {
  const router = useRouter();
  const { students: storedStudents, isHydrated } = useStudentsStore();
  const [studentId, setStudentId] = useState(initialStudentId);
  const [title, setTitle] = useState("Тренировка звука Р");
  const [mode, setMode] = useState<LessonMode>("repeat");
  const [evaluationMode, setEvaluationMode] =
    useState<LessonEvaluationMode>("target_only");
  const [selectedWordIds, setSelectedWordIds] = useState<string[]>(() =>
    allWords.slice(0, MIN_WORDS).map((word) => word.id),
  );
  const [query, setQuery] = useState("");
  const [position, setPosition] = useState<PositionFilter>("all");
  const [theme, setTheme] = useState("all");
  const [formError, setFormError] = useState("");

  useEffect(() => {
    ensureSeedLessons();
  }, []);

  const students = useMemo(() => {
    const activeStudents = storedStudents.filter((student) => student.status === "active");
    return activeStudents.length > 0 ? activeStudents : storedStudents;
  }, [storedStudents]);

  const resolvedStudentId = students.some((student) => student.id === studentId)
    ? studentId
    : students[0]?.id ?? "";

  const themes = useMemo(
    () => Array.from(new Set(allWords.map((word) => word.theme))).sort((a, b) => a.localeCompare(b, "ru")),
    [],
  );

  const filteredWords = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("ru");

    return allWords.filter((word) => {
      const matchesQuery =
        !normalizedQuery || word.word.toLocaleLowerCase("ru").includes(normalizedQuery);
      const matchesPosition = position === "all" || word.targetPosition === position;
      const matchesTheme = theme === "all" || word.theme === theme;

      return matchesQuery && matchesPosition && matchesTheme;
    });
  }, [position, query, theme]);

  const selectedWords = useMemo(
    () => selectedWordIds.map((wordId) => allWords.find((word) => word.id === wordId)).filter(Boolean) as WordExercise[],
    [selectedWordIds],
  );

  const canSubmit =
    isHydrated &&
    Boolean(resolvedStudentId) &&
    Boolean(title.trim()) &&
    selectedWordIds.length >= MIN_WORDS &&
    selectedWordIds.length <= MAX_WORDS;

  function toggleWord(wordId: string) {
    setFormError("");
    setSelectedWordIds((current) => {
      if (current.includes(wordId)) {
        return current.filter((id) => id !== wordId);
      }

      if (current.length >= MAX_WORDS) {
        setFormError(`В одном уроке может быть не больше ${MAX_WORDS} слов.`);
        return current;
      }

      return [...current, wordId];
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    try {
      const lesson = createLesson({
        title,
        studentId: resolvedStudentId,
        targetSound: "р",
        mode,
        evaluationMode,
        wordIds: selectedWordIds,
      });

      router.push(`/lessons/${lesson.id}`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Не удалось создать урок.");
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.backLink} href="/students">
          <span aria-hidden="true">←</span> Журнал учеников
        </Link>
        <span className={styles.prototypeBadge}>Локальный прототип</span>
      </header>

      <form className={styles.builder} onSubmit={handleSubmit}>
        <section className={styles.mainColumn} aria-labelledby="lesson-title">
          <div className={styles.heading}>
            <p className={styles.eyebrow}>Новый урок</p>
            <h1 id="lesson-title">Соберите короткое занятие</h1>
            <p>
              Выберите ученика, правила проверки и слова. На первом этапе работаем только
              с твёрдым звуком «Р».
            </p>
          </div>

          <section className={styles.card} aria-labelledby="details-heading">
            <div className={styles.sectionHeading}>
              <span className={styles.step}>1</span>
              <div>
                <h2 id="details-heading">Основа урока</h2>
                <p>Кому назначаем и как показываем слова.</p>
              </div>
            </div>

            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                <span>Ученик</span>
                <select
                  value={resolvedStudentId}
                  onChange={(event) => setStudentId(event.target.value)}
                  disabled={!isHydrated}
                  required
                >
                  {!isHydrated && <option value="">Загружаем журнал…</option>}
                  {isHydrated && students.length === 0 && <option value="">Нет учеников</option>}
                  {students.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name}{student.age ? `, ${student.age} лет` : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.field}>
                <span>Название урока</span>
                <input
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={80}
                  placeholder="Например, Звук Р · начало слова"
                  required
                />
              </label>

              <label className={styles.field}>
                <span>Целевой звук</span>
                <select defaultValue="р" aria-describedby="sound-note" aria-readonly="true">
                  <option value="р">Р — твёрдый</option>
                </select>
                <small id="sound-note">Другие звуки добавим после проверки прототипа.</small>
              </label>
            </div>

            <div className={styles.choiceGroups}>
              <fieldset className={styles.choiceGroup}>
                <legend>Как ребёнок получает слово</legend>
                <label className={styles.choiceCard} data-checked={mode === "repeat"}>
                  <input
                    type="radio"
                    name="mode"
                    value="repeat"
                    checked={mode === "repeat"}
                    onChange={() => setMode("repeat")}
                  />
                  <span>
                    <strong>Послушай и повтори</strong>
                    <small>Сначала звучит образец, затем ребёнок говорит.</small>
                  </span>
                </label>
                <label className={styles.choiceCard} data-checked={mode === "read"}>
                  <input
                    type="radio"
                    name="mode"
                    value="read"
                    checked={mode === "read"}
                    onChange={() => setMode("read")}
                  />
                  <span>
                    <strong>Прочитай слово</strong>
                    <small>Для детей, которые уже уверенно читают.</small>
                  </span>
                </label>
              </fieldset>

              <fieldset className={styles.choiceGroup}>
                <legend>Строгость тестовой проверки</legend>
                <label
                  className={styles.choiceCard}
                  data-checked={evaluationMode === "target_only"}
                >
                  <input
                    type="radio"
                    name="evaluationMode"
                    value="target_only"
                    checked={evaluationMode === "target_only"}
                    onChange={() => setEvaluationMode("target_only")}
                  />
                  <span>
                    <strong>Только звук «Р»</strong>
                    <small>Основной режим для автоматизации звука.</small>
                  </span>
                </label>
                <label
                  className={styles.choiceCard}
                  data-checked={evaluationMode === "full_word"}
                >
                  <input
                    type="radio"
                    name="evaluationMode"
                    value="full_word"
                    checked={evaluationMode === "full_word"}
                    onChange={() => setEvaluationMode("full_word")}
                  />
                  <span>
                    <strong>Всё слово</strong>
                    <small>Тестовая более строгая проверка.</small>
                  </span>
                </label>
              </fieldset>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="words-heading">
            <div className={styles.wordsHeader}>
              <div className={styles.sectionHeading}>
                <span className={styles.step}>2</span>
                <div>
                  <h2 id="words-heading">Слова урока</h2>
                  <p>От {MIN_WORDS} до {MAX_WORDS} слов — оптимально для короткого занятия.</p>
                </div>
              </div>
              <div
                className={styles.counter}
                data-valid={selectedWordIds.length >= MIN_WORDS}
                aria-live="polite"
              >
                <strong>{selectedWordIds.length}/{MAX_WORDS}</strong>
                <span>{getSelectionHint(selectedWordIds.length)}</span>
              </div>
            </div>

            <div className={styles.filters} aria-label="Фильтры словаря">
              <label className={styles.searchField}>
                <span className={styles.visuallyHidden}>Найти слово</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Найти слово…"
                />
              </label>

              <label>
                <span className={styles.visuallyHidden}>Позиция звука</span>
                <select
                  value={position}
                  onChange={(event) => setPosition(event.target.value as PositionFilter)}
                >
                  <option value="all">Любая позиция</option>
                  <option value="начало">В начале</option>
                  <option value="середина">В середине</option>
                  <option value="конец">В конце</option>
                </select>
              </label>

              <label>
                <span className={styles.visuallyHidden}>Тема слов</span>
                <select value={theme} onChange={(event) => setTheme(event.target.value)}>
                  <option value="all">Все темы</option>
                  {themes.map((item) => (
                    <option key={item} value={item}>
                      {item[0]?.toLocaleUpperCase("ru")}{item.slice(1)}
                    </option>
                  ))}
                </select>
              </label>

              {(query || position !== "all" || theme !== "all") && (
                <button
                  className={styles.clearButton}
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPosition("all");
                    setTheme("all");
                  }}
                >
                  Сбросить
                </button>
              )}
            </div>

            {filteredWords.length > 0 ? (
              <div className={styles.wordGrid}>
                {filteredWords.map((word) => {
                  const isSelected = selectedWordIds.includes(word.id);
                  const isUnavailable = !isSelected && selectedWordIds.length >= MAX_WORDS;

                  return (
                    <label
                      className={styles.wordCard}
                      data-selected={isSelected}
                      data-disabled={isUnavailable}
                      key={word.id}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isUnavailable}
                        onChange={() => toggleWord(word.id)}
                      />
                      <span className={styles.wordSymbol} aria-hidden="true">
                        {word.rewardSymbol}
                      </span>
                      <span className={styles.wordInfo}>
                        <strong>{word.word}</strong>
                        <small>{word.targetPosition} · {word.theme}</small>
                      </span>
                      <span className={styles.checkmark} aria-hidden="true">✓</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className={styles.emptyWords}>
                <strong>По этим фильтрам слов нет.</strong>
                <span>Сбросьте один из фильтров и попробуйте снова.</span>
              </div>
            )}
          </section>
        </section>

        <aside className={styles.summary} aria-labelledby="summary-heading">
          <div className={styles.summaryCard}>
            <p className={styles.summaryKicker}>Проверка перед стартом</p>
            <h2 id="summary-heading">{title.trim() || "Новый урок"}</h2>

            <dl className={styles.summaryFacts}>
              <div>
                <dt>Ученик</dt>
                <dd>{students.find((student) => student.id === resolvedStudentId)?.name ?? "Не выбран"}</dd>
              </div>
              <div>
                <dt>Режим</dt>
                <dd>{mode === "repeat" ? "Послушай и повтори" : "Прочитай слово"}</dd>
              </div>
              <div>
                <dt>Проверка</dt>
                <dd>{evaluationMode === "target_only" ? "Только звук Р" : "Всё слово"}</dd>
              </div>
            </dl>

            <div className={styles.selectedPreview}>
              <div>
                <span>Выбранные слова</span>
                <strong>{selectedWordIds.length}</strong>
              </div>
              <ol>
                {selectedWords.map((word) => (
                  <li key={word.id} title={word.word}>
                    <span aria-hidden="true">{word.rewardSymbol}</span>
                    <span>{word.word}</span>
                  </li>
                ))}
              </ol>
            </div>

            {formError && (
              <p className={styles.formError} role="alert">
                {formError}
              </p>
            )}

            <button className={styles.submitButton} type="submit" disabled={!canSubmit}>
              Создать и открыть урок <span aria-hidden="true">→</span>
            </button>
            <p className={styles.localNote}>
              Данные прототипа сохраняются только в этом браузере.
            </p>
          </div>
        </aside>
      </form>
    </main>
  );
}
