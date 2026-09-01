import type { CreateLessonInput, LessonPlan } from "./types";

export const LESSON_STORAGE_KEY = "logomom.lessons.v1";

const DEMO_LESSON_ID = "lesson-demo-r";
const MIN_WORDS = 6;
const MAX_WORDS = 12;

function isClient(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function createSeedLesson(): LessonPlan {
  const now = new Date().toISOString();

  return {
    id: DEMO_LESSON_ID,
    title: "Знакомство со звуком Р",
    studentId: "demo-misha",
    targetSound: "р",
    mode: "repeat",
    evaluationMode: "target_only",
    wordIds: ["ryba", "roza", "raketa", "robot", "raduga", "grusha", "tigr", "baraban"],
    status: "planned",
    createdAt: now,
    updatedAt: now,
  };
}

function isLessonPlan(value: unknown): value is LessonPlan {
  if (!value || typeof value !== "object") {
    return false;
  }

  const lesson = value as Partial<LessonPlan>;

  return (
    typeof lesson.id === "string" &&
    typeof lesson.title === "string" &&
    typeof lesson.studentId === "string" &&
    typeof lesson.targetSound === "string" &&
    (lesson.mode === "repeat" || lesson.mode === "read") &&
    (lesson.evaluationMode === "target_only" || lesson.evaluationMode === "full_word") &&
    Array.isArray(lesson.wordIds) &&
    lesson.wordIds.every((wordId) => typeof wordId === "string") &&
    (lesson.status === "planned" || lesson.status === "completed") &&
    typeof lesson.createdAt === "string" &&
    typeof lesson.updatedAt === "string"
  );
}

function readStoredLessons(): LessonPlan[] {
  if (!isClient()) {
    return [];
  }

  try {
    const stored = window.localStorage.getItem(LESSON_STORAGE_KEY);
    if (!stored) {
      return [];
    }

    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter(isLessonPlan) : [];
  } catch {
    return [];
  }
}

function makeLessonId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `lesson-${crypto.randomUUID()}`;
  }

  return `lesson-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function saveLessons(lessons: LessonPlan[]): LessonPlan[] {
  if (isClient()) {
    window.localStorage.setItem(LESSON_STORAGE_KEY, JSON.stringify(lessons));
  }

  return lessons;
}

export function ensureSeedLessons(): LessonPlan[] {
  if (!isClient()) {
    return [];
  }

  const lessons = readStoredLessons();
  if (lessons.length > 0) {
    return lessons;
  }

  return saveLessons([createSeedLesson()]);
}

export function getLessons(): LessonPlan[] {
  return ensureSeedLessons();
}

export function findLesson(id: string): LessonPlan | undefined {
  return getLessons().find((lesson) => lesson.id === id);
}

export const getLessonById = findLesson;

export function saveLesson(lesson: LessonPlan): LessonPlan {
  const lessons = getLessons();
  const lessonIndex = lessons.findIndex((item) => item.id === lesson.id);
  const nextLessons = [...lessons];

  if (lessonIndex === -1) {
    nextLessons.unshift(lesson);
  } else {
    nextLessons[lessonIndex] = lesson;
  }

  saveLessons(nextLessons);
  return lesson;
}

export function createLesson(input: CreateLessonInput): LessonPlan {
  const title = input.title.trim();
  const studentId = input.studentId.trim();
  const targetSound = input.targetSound.trim().toLocaleLowerCase("ru");
  const wordIds = Array.from(new Set(input.wordIds));

  if (!title) {
    throw new Error("Укажите название урока.");
  }

  if (!studentId) {
    throw new Error("Выберите ученика.");
  }

  if (!targetSound) {
    throw new Error("Выберите целевой звук.");
  }

  if (wordIds.length < MIN_WORDS || wordIds.length > MAX_WORDS) {
    throw new Error(`Для урока нужно выбрать от ${MIN_WORDS} до ${MAX_WORDS} слов.`);
  }

  const now = new Date().toISOString();
  const lesson: LessonPlan = {
    ...input,
    id: makeLessonId(),
    title,
    studentId,
    targetSound,
    wordIds,
    status: "planned",
    createdAt: now,
    updatedAt: now,
  };

  return saveLesson(lesson);
}

export function markCompleted(id: string): LessonPlan | undefined {
  const lesson = findLesson(id);
  if (!lesson) {
    return undefined;
  }

  return saveLesson({
    ...lesson,
    status: "completed",
    updatedAt: new Date().toISOString(),
  });
}

export const markLessonCompleted = markCompleted;
