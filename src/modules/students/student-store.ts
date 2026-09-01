import type { CreateStudentInput, Student, StudentStatus, StudentUpdate } from "./types";

export const STUDENTS_STORAGE_KEY = "logomom.students.v1";

const STUDENTS_CHANGED_EVENT = "logomom:students-changed";
const STORAGE_VERSION = 1;

type StoredStudents = {
  version: typeof STORAGE_VERSION;
  students: Student[];
};

const isBrowser = () => typeof window !== "undefined";

const isStudentStatus = (value: unknown): value is StudentStatus =>
  value === "active" || value === "paused" || value === "archived";

const normalizeText = (value: unknown, maximumLength: number) =>
  typeof value === "string" ? value.trim().slice(0, maximumLength) : "";

const normalizeSounds = (value: unknown) => {
  if (!Array.isArray(value)) return [];

  return [...new Set(value.map((item) => normalizeText(item, 12)).filter(Boolean))].slice(0, 12);
};

const normalizeIsoDate = (value: unknown, fallback: string) => {
  if (typeof value !== "string") return fallback;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? fallback : date.toISOString();
};

const normalizeStudent = (value: unknown): Student | null => {
  if (!value || typeof value !== "object") return null;

  const raw = value as Record<string, unknown>;
  const name = normalizeText(raw.name, 80);
  const id = normalizeText(raw.id, 100);

  if (!id || !name) return null;

  const now = new Date().toISOString();
  const age = typeof raw.age === "number" && Number.isInteger(raw.age) && raw.age >= 2 && raw.age <= 18
    ? raw.age
    : undefined;
  const completedLessons =
    typeof raw.completedLessons === "number" && Number.isInteger(raw.completedLessons)
      ? Math.max(0, raw.completedLessons)
      : 0;
  const lastLessonAt = raw.lastLessonAt
    ? normalizeIsoDate(raw.lastLessonAt, "") || undefined
    : undefined;

  return {
    id,
    name,
    age,
    targetSounds: normalizeSounds(raw.targetSounds),
    notes: normalizeText(raw.notes, 600),
    status: isStudentStatus(raw.status) ? raw.status : "active",
    completedLessons,
    lastLessonAt,
    createdAt: normalizeIsoDate(raw.createdAt, now),
    updatedAt: normalizeIsoDate(raw.updatedAt, now),
    isDemo: raw.isDemo === true || undefined,
  };
};

const daysAgo = (days: number) => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date.toISOString();
};

const createDemoStudents = (): Student[] => [
  {
    id: "demo-misha",
    name: "Миша",
    age: 6,
    targetSounds: ["Р"],
    notes: "Начинаем со слов, где звук находится в начале.",
    status: "active",
    completedLessons: 3,
    lastLessonAt: daysAgo(2),
    createdAt: daysAgo(18),
    updatedAt: daysAgo(2),
    isDemo: true,
  },
  {
    id: "demo-sonya",
    name: "Соня",
    age: 7,
    targetSounds: ["Р", "Рь"],
    notes: "Читает короткие слова. Нужен спокойный темп.",
    status: "active",
    completedLessons: 5,
    lastLessonAt: daysAgo(1),
    createdAt: daysAgo(24),
    updatedAt: daysAgo(1),
    isDemo: true,
  },
  {
    id: "demo-lev",
    name: "Лев",
    age: 5,
    targetSounds: ["Л"],
    notes: "Профиль-пример. Можно перевести в архив или оставить для знакомства.",
    status: "paused",
    completedLessons: 1,
    lastLessonAt: daysAgo(9),
    createdAt: daysAgo(12),
    updatedAt: daysAgo(9),
    isDemo: true,
  },
];

const parseStoredStudents = (raw: string): Student[] | null => {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const candidate = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { students?: unknown }).students)
        ? (parsed as { students: unknown[] }).students
        : null;

    if (!candidate) return null;
    return candidate.map(normalizeStudent).filter((student): student is Student => student !== null);
  } catch {
    return null;
  }
};

const notifySubscribers = () => {
  if (isBrowser()) window.dispatchEvent(new Event(STUDENTS_CHANGED_EVENT));
};

export const saveStudents = (students: Student[]) => {
  if (!isBrowser()) return;

  const normalized = students.map(normalizeStudent).filter((student): student is Student => student !== null);
  const payload: StoredStudents = { version: STORAGE_VERSION, students: normalized };
  window.localStorage.setItem(STUDENTS_STORAGE_KEY, JSON.stringify(payload));
  notifySubscribers();
};

/** Seeds anonymous examples only when there are no readable profiles yet. */
export const ensureSeedStudents = (): Student[] => {
  if (!isBrowser()) return [];

  const raw = window.localStorage.getItem(STUDENTS_STORAGE_KEY);
  const stored = raw ? parseStoredStudents(raw) : null;

  if (stored?.length) return stored;

  const demos = createDemoStudents();
  saveStudents(demos);
  return demos;
};

export const getStudents = (): Student[] => ensureSeedStudents();

export const getStudentById = (id: string): Student | undefined =>
  getStudents().find((student) => student.id === id);

const createId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `student-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
};

const validateCreateInput = (input: CreateStudentInput) => {
  const name = normalizeText(input.name, 80);
  if (name.length < 2) throw new Error("Укажите имя длиной не менее двух символов.");

  if (input.age !== undefined && (!Number.isInteger(input.age) || input.age < 2 || input.age > 18)) {
    throw new Error("Возраст должен быть целым числом от 2 до 18.");
  }

  const targetSounds = normalizeSounds(input.targetSounds);
  if (!targetSounds.length) throw new Error("Выберите хотя бы один целевой звук.");

  return {
    name,
    age: input.age,
    targetSounds,
    notes: normalizeText(input.notes, 600),
    status: input.status === "paused" ? "paused" as const : "active" as const,
  };
};

export const createStudent = (input: CreateStudentInput): Student => {
  const safeInput = validateCreateInput(input);
  const now = new Date().toISOString();
  const student: Student = {
    id: createId(),
    ...safeInput,
    completedLessons: 0,
    createdAt: now,
    updatedAt: now,
  };

  saveStudents([student, ...getStudents()]);
  return student;
};

export const updateStudent = (id: string, update: StudentUpdate): Student | null => {
  let updated: Student | null = null;
  const students = getStudents().map((student) => {
    if (student.id !== id) return student;

    const candidate = normalizeStudent({
      ...student,
      ...update,
      id: student.id,
      createdAt: student.createdAt,
      updatedAt: new Date().toISOString(),
    });

    if (!candidate) throw new Error("Не удалось обновить профиль ученика.");
    updated = candidate;
    return candidate;
  });

  if (updated) saveStudents(students);
  return updated;
};

export const setStudentStatus = (id: string, status: StudentStatus) =>
  updateStudent(id, { status });

export const subscribeToStudents = (listener: () => void) => {
  if (!isBrowser()) return () => undefined;

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STUDENTS_STORAGE_KEY) listener();
  };

  window.addEventListener(STUDENTS_CHANGED_EVENT, listener);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(STUDENTS_CHANGED_EVENT, listener);
    window.removeEventListener("storage", handleStorage);
  };
};
