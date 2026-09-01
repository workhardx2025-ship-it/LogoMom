import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LESSON_STORAGE_KEY,
  createLesson,
  ensureSeedLessons,
  getLessonById,
  getLessons,
  markLessonCompleted,
} from "./store";

class MemoryStorage {
  private values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
}

describe("lesson store", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: new MemoryStorage() });
  });

  it("создаёт демонстрационный урок в пустом хранилище", () => {
    const lessons = ensureSeedLessons();

    expect(lessons).toHaveLength(1);
    expect(lessons[0]).toMatchObject({
      id: "lesson-demo-r",
      studentId: "demo-misha",
      status: "planned",
    });
    expect(window.localStorage.getItem(LESSON_STORAGE_KEY)).not.toBeNull();
  });

  it("создаёт урок с уникальным набором из 6–12 слов", () => {
    const lesson = createLesson({
      title: "  Р в начале слова  ",
      studentId: "demo-sonya",
      targetSound: "Р",
      mode: "read",
      evaluationMode: "full_word",
      wordIds: ["ryba", "roza", "raketa", "robot", "raduga", "grusha"],
    });

    expect(lesson.title).toBe("Р в начале слова");
    expect(lesson.targetSound).toBe("р");
    expect(getLessons()).toHaveLength(2);
    expect(getLessonById(lesson.id)).toEqual(lesson);
  });

  it("помечает существующий урок завершённым", () => {
    const [seedLesson] = ensureSeedLessons();
    const completed = markLessonCompleted(seedLesson.id);

    expect(completed?.status).toBe("completed");
    expect(getLessonById(seedLesson.id)?.status).toBe("completed");
  });
});
