"use client";

import Link from "next/link";
import { FormEvent, useId, useMemo, useRef, useState } from "react";

import { AdultPilotGate } from "@/src/modules/exercise/components/AdultPilotGate";
import {
  STUDENT_STATUS_LABELS,
  useStudentsStore,
  type CreateStudentInput,
  type Student,
  type StudentStatus,
} from "@/src/modules/students";

import { StudentAttemptHistory } from "./StudentAttemptHistory";
import styles from "./students.module.css";

const SOUND_OPTIONS = ["Р", "Рь", "Л", "Ль", "С", "З", "Ш", "Ж", "Ч", "Щ"];

type StatusFilter = StudentStatus | "all";
type FormErrors = Partial<Record<"name" | "age" | "targetSounds" | "notes" | "form", string>>;

const initialForm: CreateStudentInput & { ageText: string } = {
  name: "",
  ageText: "",
  targetSounds: ["Р"],
  notes: "",
  status: "active",
};

const formatDate = (value?: string) => {
  if (!value) return "занятий ещё не было";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(new Date(value));
};

const avatarTone = (name: string) => {
  const tones = ["mint", "blue", "yellow", "coral"] as const;
  const total = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return tones[total % tones.length];
};

const validateForm = (form: typeof initialForm): FormErrors => {
  const errors: FormErrors = {};
  const name = form.name.trim();

  if (name.length < 2) errors.name = "Введите имя — минимум 2 символа.";
  if (name.length > 80) errors.name = "Имя не должно быть длиннее 80 символов.";

  if (form.ageText) {
    const age = Number(form.ageText);
    if (!Number.isInteger(age) || age < 2 || age > 18) {
      errors.age = "Укажите целый возраст от 2 до 18 лет.";
    }
  }

  if (!form.targetSounds.length) errors.targetSounds = "Выберите хотя бы один звук.";
  if ((form.notes ?? "").length > 600) errors.notes = "Оставьте не более 600 символов.";
  return errors;
};

function StudentCard({
  student,
  onStatusChange,
  historyExpanded,
  onToggleHistory,
}: {
  student: Student;
  onStatusChange: (id: string, status: StudentStatus) => void;
  historyExpanded: boolean;
  onToggleHistory: () => void;
}) {
  const historyId = useId();
  const initials = student.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toLocaleUpperCase("ru-RU");

  return (
    <article className={styles.studentCard}>
      <div className={styles.cardTop}>
        <div className={styles.studentIdentity}>
          <div className={styles.avatar} data-tone={avatarTone(student.name)} aria-hidden="true">
            {initials}
          </div>
          <div>
            <div className={styles.nameLine}>
              <h3>{student.name}</h3>
              {student.isDemo ? <span className={styles.demoBadge}>Пример</span> : null}
            </div>
            <p>{student.age ? `${student.age} лет` : "Возраст не указан"}</p>
          </div>
        </div>

        <label className={styles.statusControl}>
          <span className={styles.visuallyHidden}>Статус ученика {student.name}</span>
          <span className={styles.statusDot} data-status={student.status} aria-hidden="true" />
          <select
            value={student.status}
            onChange={(event) => onStatusChange(student.id, event.target.value as StudentStatus)}
            aria-label={`Статус ученика ${student.name}`}
          >
            {(Object.keys(STUDENT_STATUS_LABELS) as StudentStatus[]).map((status) => (
              <option key={status} value={status}>
                {STUDENT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.soundRow} aria-label={`Целевые звуки: ${student.targetSounds.join(", ")}`}>
        <span className={styles.cardLabel}>В работе</span>
        <div className={styles.soundList}>
          {student.targetSounds.map((sound) => (
            <span className={styles.soundBadge} key={sound}>
              {sound}
            </span>
          ))}
        </div>
      </div>

      {student.notes ? <p className={styles.notes}>{student.notes}</p> : <p className={styles.notesMuted}>Заметок пока нет</p>}

      <div className={styles.cardFooter}>
        <div className={styles.cardStats}>
          <span><strong>{student.completedLessons}</strong> занятий</span>
          <span>Последнее: {formatDate(student.lastLessonAt)}</span>
        </div>
        <div className={styles.cardActions}>
          <button type="button" className={styles.historyToggle} onClick={onToggleHistory}
            aria-expanded={historyExpanded} aria-controls={historyExpanded ? historyId : undefined}>
            {historyExpanded ? "Свернуть историю" : "История попыток"}
            <span className={styles.visuallyHidden}> — {student.name}</span>
          </button>
          <Link className={styles.lessonLink} href={`/lessons/new?studentId=${encodeURIComponent(student.id)}`}>
            Создать урок <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      {historyExpanded && (
        <div id={historyId}>
          <AdultPilotGate allowSetup={false} promptOnMount openLabel="Открыть историю по коду взрослого"
            setupMessage="Сначала задайте код взрослого в уроке перед записью первой попытки.">
            <StudentAttemptHistory studentId={student.id} />
          </AdultPilotGate>
        </div>
      )}
    </article>
  );
}

export function StudentsPageClient() {
  const { students, isHydrated, error, addStudent, changeStatus } = useStudentsStore();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [historyStudentId, setHistoryStudentId] = useState<string | null>(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [announcement, setAnnouncement] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const filteredStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("ru-RU");
    return students.filter((student) => {
      const matchesStatus = statusFilter === "all" || student.status === statusFilter;
      const searchable = [student.name, student.notes, ...student.targetSounds]
        .join(" ")
        .toLocaleLowerCase("ru-RU");
      return matchesStatus && (!normalizedQuery || searchable.includes(normalizedQuery));
    });
  }, [query, statusFilter, students]);

  const summary = useMemo(
    () => ({
      total: students.length,
      active: students.filter((student) => student.status === "active").length,
      lessons: students.reduce((sum, student) => sum + student.completedLessons, 0),
    }),
    [students],
  );

  const updateSound = (sound: string) => {
    setForm((current) => ({
      ...current,
      targetSounds: current.targetSounds.includes(sound)
        ? current.targetSounds.filter((item) => item !== sound)
        : [...current.targetSounds, sound],
    }));
    setFormErrors((current) => ({ ...current, targetSounds: undefined }));
  };

  const focusForm = () => {
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => nameInputRef.current?.focus(), 350);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors = validateForm(form);
    setFormErrors(errors);

    if (Object.keys(errors).length) {
      setAnnouncement("Проверьте поля формы.");
      const firstInvalid = formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
      firstInvalid?.focus();
      return;
    }

    try {
      const student = addStudent({
        name: form.name.trim(),
        age: form.ageText ? Number(form.ageText) : undefined,
        targetSounds: form.targetSounds,
        notes: form.notes?.trim(),
        status: form.status,
      });
      setForm(initialForm);
      setFormErrors({});
      setAnnouncement(`${student.name} добавлен в журнал.`);
    } catch (submitError) {
      setFormErrors({
        form: submitError instanceof Error ? submitError.message : "Не удалось сохранить профиль.",
      });
      setAnnouncement("Не удалось сохранить профиль.");
    }
  };

  const handleStatusChange = (id: string, status: StudentStatus) => {
    const updated = changeStatus(id, status);
    if (updated) setAnnouncement(`Статус ученика ${updated.name}: ${STUDENT_STATUS_LABELS[status]}.`);
  };

  return (
    <main className={styles.page}>
      <section className={styles.intro} aria-labelledby="students-title">
        <div>
          <p className={styles.eyebrow}>Рабочее пространство логопеда</p>
          <h1 className={styles.title} id="students-title">Журнал учеников</h1>
          <p className={styles.subtitle}>Храните краткий контекст и собирайте персональные уроки без лишних данных.</p>
        </div>
        <button className={styles.primaryButton} type="button" onClick={focusForm}>
          <span aria-hidden="true">＋</span> Новый ученик
        </button>
      </section>

      <div className={styles.localNotice} role="note">
        <span className={styles.noticeIcon} aria-hidden="true">✓</span>
        <p><strong>Локальный прототип.</strong> Профили сохраняются только в браузере на этом устройстве.</p>
      </div>

      <section className={styles.summaryGrid} aria-label="Сводка журнала">
        <article className={styles.summaryCard}>
          <span className={styles.summaryIcon} data-tone="coral" aria-hidden="true">У</span>
          <div><strong>{isHydrated ? summary.total : "—"}</strong><span>всего учеников</span></div>
        </article>
        <article className={styles.summaryCard}>
          <span className={styles.summaryIcon} data-tone="mint" aria-hidden="true">●</span>
          <div><strong>{isHydrated ? summary.active : "—"}</strong><span>занимаются сейчас</span></div>
        </article>
        <article className={styles.summaryCard}>
          <span className={styles.summaryIcon} data-tone="yellow" aria-hidden="true">✓</span>
          <div><strong>{isHydrated ? summary.lessons : "—"}</strong><span>уроков завершено</span></div>
        </article>
      </section>

      <div className={styles.workspace}>
        <section className={styles.journal} aria-labelledby="journal-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="journal-heading">Ученики</h2>
              <p>{filteredStudents.length} {filteredStudents.length === 1 ? "профиль" : "профилей"} в подборке</p>
            </div>
          </div>

          <div className={styles.toolbar}>
            <label className={styles.searchField}>
              <span className={styles.visuallyHidden}>Поиск учеников</span>
              <span className={styles.searchIcon} aria-hidden="true">⌕</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Найти по имени или звуку"
              />
            </label>
            <label className={styles.filterField}>
              <span>Статус</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
                <option value="all">Все</option>
                <option value="active">Активные</option>
                <option value="paused">На паузе</option>
                <option value="archived">В архиве</option>
              </select>
            </label>
          </div>

          {error ? <p className={styles.pageError} role="alert">{error}</p> : null}

          {!isHydrated ? (
            <div className={styles.loadingList} aria-label="Загрузка журнала" aria-busy="true">
              <span /><span /><span />
            </div>
          ) : filteredStudents.length ? (
            <div className={styles.studentList}>
              {filteredStudents.map((student) => (
                <StudentCard key={student.id} student={student} onStatusChange={handleStatusChange}
                  historyExpanded={historyStudentId === student.id}
                  onToggleHistory={() => setHistoryStudentId((id) => id === student.id ? null : student.id)} />
              ))}
            </div>
          ) : (
            <div className={styles.emptyState}>
              <span aria-hidden="true">○</span>
              <h3>Никого не нашли</h3>
              <p>Попробуйте изменить запрос или фильтр статуса.</p>
              <button type="button" onClick={() => { setQuery(""); setStatusFilter("all"); }}>
                Сбросить фильтры
              </button>
            </div>
          )}
        </section>

        <aside className={styles.formPanel} aria-labelledby="new-student-heading">
          <div className={styles.formHeader}>
            <span className={styles.formSymbol} aria-hidden="true">＋</span>
            <div>
              <p>Новый профиль</p>
              <h2 id="new-student-heading">Добавить ученика</h2>
            </div>
          </div>
          <p className={styles.formIntro}>Для старта достаточно имени и звука. Остальное можно уточнить позже.</p>

          <form className={styles.studentForm} ref={formRef} onSubmit={handleSubmit} noValidate>
            {formErrors.form ? <p className={styles.formErrorBanner} role="alert">{formErrors.form}</p> : null}

            <label className={styles.field}>
              <span>Имя <b aria-hidden="true">*</b></span>
              <input
                ref={nameInputRef}
                name="studentName"
                autoComplete="off"
                value={form.name}
                maxLength={80}
                onChange={(event) => {
                  setForm((current) => ({ ...current, name: event.target.value }));
                  setFormErrors((current) => ({ ...current, name: undefined }));
                }}
                placeholder="Например, Маша"
                aria-invalid={Boolean(formErrors.name)}
                aria-describedby={formErrors.name ? "student-name-error" : undefined}
              />
              {formErrors.name ? <small className={styles.fieldError} id="student-name-error">{formErrors.name}</small> : null}
            </label>

            <label className={styles.field}>
              <span>Возраст <em>необязательно</em></span>
              <div className={styles.ageInput}>
                <input
                  name="studentAge"
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={18}
                  value={form.ageText}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, ageText: event.target.value }));
                    setFormErrors((current) => ({ ...current, age: undefined }));
                  }}
                  placeholder="6"
                  aria-invalid={Boolean(formErrors.age)}
                  aria-describedby={formErrors.age ? "student-age-error" : undefined}
                />
                <span>лет</span>
              </div>
              {formErrors.age ? <small className={styles.fieldError} id="student-age-error">{formErrors.age}</small> : null}
            </label>

            <fieldset className={styles.soundFieldset} aria-describedby={formErrors.targetSounds ? "student-sounds-error" : undefined}>
              <legend>Целевые звуки <b aria-hidden="true">*</b></legend>
              <div className={styles.soundPicker}>
                {SOUND_OPTIONS.map((sound) => {
                  const checked = form.targetSounds.includes(sound);
                  return (
                    <label key={sound} className={styles.soundChoice} data-checked={checked}>
                      <input type="checkbox" checked={checked} onChange={() => updateSound(sound)} />
                      <span>{sound}</span>
                    </label>
                  );
                })}
              </div>
              {formErrors.targetSounds ? <small className={styles.fieldError} id="student-sounds-error">{formErrors.targetSounds}</small> : null}
            </fieldset>

            <label className={styles.field}>
              <span>Короткая заметка <em>необязательно</em></span>
              <textarea
                name="studentNotes"
                rows={4}
                maxLength={600}
                value={form.notes}
                onChange={(event) => {
                  setForm((current) => ({ ...current, notes: event.target.value }));
                  setFormErrors((current) => ({ ...current, notes: undefined }));
                }}
                placeholder="С чего начать и что важно учесть"
                aria-invalid={Boolean(formErrors.notes)}
                aria-describedby="notes-hint"
              />
              <small className={styles.fieldHint} id="notes-hint">Не указывайте диагнозы, контакты и другие лишние личные данные.</small>
              <span className={styles.characterCount}>{form.notes?.length ?? 0}/600</span>
            </label>

            <label className={styles.field}>
              <span>Статус</span>
              <select
                value={form.status}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  status: event.target.value as "active" | "paused",
                }))}
              >
                <option value="active">Активен</option>
                <option value="paused">На паузе</option>
              </select>
            </label>

            <button className={styles.submitButton} type="submit">Добавить в журнал</button>
            <p className={styles.requiredHint}><b aria-hidden="true">*</b> обязательные поля</p>
          </form>
        </aside>
      </div>

      <p className={styles.liveRegion} aria-live="polite" aria-atomic="true">{announcement}</p>
    </main>
  );
}
