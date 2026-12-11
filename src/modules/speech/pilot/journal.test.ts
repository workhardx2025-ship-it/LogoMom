import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { comparisonStatus, readJournalEntry, readStudentJournal, saveJournalEntry, writeLiveJournalEntry, type JournalEntry } from "./journal";

const first: JournalEntry = {
  id: "attempt-first", studentId: "student-one", lessonId: "lesson-private", wordId: "ryba",
  word: "рыба", position: "начало", recordedAt: "2026-03-01T10:00:00.000Z",
  rating: "clear", tokens: null,
};

const createKey = () => crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);

describe("private pilot journal", () => {
  const values = new Map<string, string>();
  const storage = {
    get length() { return values.size; },
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => values.set(name, value),
    key: (index: number) => Array.from(values.keys())[index] ?? null,
  };
  let key: CryptoKey;

  beforeEach(async () => {
    values.clear();
    vi.stubGlobal("window", { localStorage: storage });
    key = await createKey();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("retains concurrent attempts and returns only the selected student's entries, newest first", async () => {
    const later = { ...first, id: "attempt-later", recordedAt: "2026-03-02T10:00:00.000Z" };
    const other = { ...first, studentId: "student-two" };
    await Promise.all([first, later, other].map((entry) => saveJournalEntry(key, entry)));
    await expect(readStudentJournal(key, first.studentId)).resolves.toEqual([later, first]);
    await expect(readStudentJournal(key, other.studentId)).resolves.toEqual([other]);
    await expect(readJournalEntry(key, other.studentId, later.id)).resolves.toBeNull();
  });

  it("upgrades the original rating in place, including after a retry of the initial save", async () => {
    const result = { ...first, tokens: ["r", "ɨ", "b", "ə"] };
    await Promise.all([saveJournalEntry(key, first), saveJournalEntry(key, result)]);
    await saveJournalEntry(key, first);
    await expect(readJournalEntry(key, first.studentId, first.id)).resolves.toEqual(result);
    await expect(saveJournalEntry(key, { ...result, rating: "repeat" })).rejects.toThrow();
    expect(values.size).toBe(1);
  });

  it("saves a result on its own and later attaches an adult rating to the same attempt", async () => {
    const result = { ...first, rating: null, tokens: ["r", "a"] };
    const rated: JournalEntry = { ...result, rating: "repeat", ratingTiming: "after_result" };
    await saveJournalEntry(key, result);
    await expect(readStudentJournal(key, first.studentId)).resolves.toEqual([result]);
    await saveJournalEntry(key, rated);
    await saveJournalEntry(key, result);
    await saveJournalEntry(key, { ...rated, ratingTiming: "before_result", tokens: null });
    await expect(readStudentJournal(key, first.studentId)).resolves.toEqual([rated]);
  });

  it("can finish a private attempt with only the lesson's encryption key", async () => {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const writing = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
    const reading = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    const earlyRating: JournalEntry = { ...first, ratingTiming: "before_result" };
    const complete = { ...earlyRating, tokens: ["r", "ɨ", "b", "ə"] };
    await writeLiveJournalEntry(writing, earlyRating);
    await writeLiveJournalEntry(writing, complete);
    expect(values.size).toBe(1);
    await expect(readStudentJournal(writing, first.studentId)).rejects.toThrow();
    await expect(readStudentJournal(reading, first.studentId)).resolves.toEqual([complete]);
  });

  it("merges concurrent rating and transcription writes, retaining an empty completed result", async () => {
    const result = { ...first, rating: null, tokens: [] };
    const rating: JournalEntry = { ...first, ratingTiming: "after_result" };
    await Promise.all([saveJournalEntry(key, result), saveJournalEntry(key, rating)]);
    await saveJournalEntry(key, { ...result, tokens: ["r"] });
    await expect(readStudentJournal(key, first.studentId)).resolves.toEqual([{ ...rating, tokens: [] }]);
  });

  it("uses fresh IVs, saves only journal fields and exposes no observation in storage", async () => {
    const result = { ...first, tokens: ["ɾ", "ɨ", "b", "ə"] };
    const recording = { ...result, audio: new Blob(["voice"]), score: 100 };
    await saveJournalEntry(key, { ...recording, rating: null });
    const [name, value] = Array.from(values.entries())[0];
    for (const privateText of [first.studentId, first.id, first.word, first.lessonId!, result.tokens.join(","), first.recordedAt]) {
      expect(name + value).not.toContain(privateText);
    }
    await saveJournalEntry(key, recording);
    expect(value.split(".")[0]).not.toBe(values.get(name)!.split(".")[0]);
    await expect(readJournalEntry(key, first.studentId, first.id)).resolves.toEqual(result);
    await expect(readStudentJournal(await createKey(), first.studentId)).rejects.toThrow();
  });

  it("reports write failures and unreadable records", async () => {
    vi.spyOn(storage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
    await expect(saveJournalEntry(key, first)).rejects.toThrow("quota");
    await saveJournalEntry(key, first);
    const [name] = values.keys();
    values.set(name, "unreadable");
    await expect(readStudentJournal(key, first.studentId)).rejects.toThrow();
    await expect(saveJournalEntry(key, first)).rejects.toThrow();
  });

  it("keeps the original full-word result for a custom word when the adult rates it later", async () => {
    const recorded: JournalEntry = { ...first, word: "мама", wordId: "custom:мама", position: null,
      tokens: ["m", "a", "m", "ə"], wholeWordMatch: true, rating: null };
    await writeLiveJournalEntry(key, recorded);
    await saveJournalEntry(key, { ...recorded, wholeWordMatch: undefined, rating: "repeat" });
    const [rated] = await readStudentJournal(key, first.studentId);
    expect(rated.wholeWordMatch).toBe(true);
    expect(comparisonStatus(rated)).toBe("disagree");
    expect(comparisonStatus({ ...rated, wholeWordMatch: false })).toBe("agree");
    expect(comparisonStatus({ ...rated, wholeWordMatch: undefined })).toBe("inconclusive");
    expect(comparisonStatus({ ...rated, tokens: [] })).toBe("inconclusive");
  });
});

it.each<[
  JournalEntry["rating"], JournalEntry["tokens"], JournalEntry["position"], ReturnType<typeof comparisonStatus>,
]>([
  ["clear", ["r", "ɨ"], "начало", "agree"],
  ["clear", ["r", "ɨ"], "конец", "disagree"],
  ["repeat", ["r", "ɨ"], "конец", "agree"],
  ["repeat", ["t", "o", "ɾ"], "конец", "disagree"],
  ["clear", ["k", "ɾ", "o"], "середина", "agree"],
  ["clear", ["r", "o", "ɾ"], "середина", "disagree"],
  [null, ["r"], "начало", "inconclusive"],
  [null, ["t"], "начало", "inconclusive"],
  ["unsure", ["r"], "начало", "inconclusive"],
  ["clear", null, "начало", "inconclusive"],
  ["repeat", [], "конец", "inconclusive"],
  ["repeat", ["r", "o"], "середина", "inconclusive"],
])("compares rating %s and tokens %j in position %s", (rating, tokens, position, expected) => {
  expect(comparisonStatus({ ...first, rating, tokens, position })).toBe(expected);
});
