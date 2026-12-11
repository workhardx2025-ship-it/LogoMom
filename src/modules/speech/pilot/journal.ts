import type { WordExercise } from "../../content/types";
import { observePilotPosition } from "../../exercise/components/pilot-observation";

export type PilotRating = "clear" | "repeat" | "unsure";

export const pilotRatingLabels: Record<PilotRating, string> = {
  clear: "Слышу чёткий «р»",
  repeat: "Стоит повторить",
  unsure: "Затрудняюсь оценить",
};

const wholeWordRatings = { ...pilotRatingLabels, clear: "Слово произнесено верно" };

export function ratingLabelsFor(position: WordExercise["targetPosition"]) {
  return position === null ? wholeWordRatings : pilotRatingLabels;
}

export type JournalEntry = {
  id: string;
  studentId: string;
  lessonId?: string;
  wordId: string;
  word: string;
  position: WordExercise["targetPosition"];
  recordedAt: string;
  rating: PilotRating | null;
  /** Older entries have a rating recorded before the result and omit this field. */
  ratingTiming?: "before_result" | "after_result";
  tokens: string[] | null;
  /** Result of the experimental whole-word check at the time of this recording. */
  wholeWordMatch?: boolean;
};

export function comparisonStatus(entry: JournalEntry): "agree" | "disagree" | "inconclusive" {
  if (entry.rating === null || entry.rating === "unsure" || !entry.tokens?.length) return "inconclusive";
  if (entry.position === null) {
    if (entry.wholeWordMatch === undefined) return "inconclusive";
    return (entry.rating === "clear") === entry.wholeWordMatch ? "agree" : "disagree";
  }
  const { kind } = observePilotPosition(entry.tokens, entry.position);
  if (kind === "empty" || kind === "too-short") return "inconclusive";
  return (entry.rating === "clear") === (kind === "present") ? "agree" : "disagree";
}

const prefix = "logomom.pilot.journal.v1.";
const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

function fromBase64(encoded: string) {
  return Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
}

async function entryName(studentId: string, attemptId: string) {
  // The random attempt ID keeps even known demo student IDs out of the index.
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(JSON.stringify([studentId, attemptId])));
  return prefix + toBase64(new Uint8Array(digest));
}

async function decryptEntry(key: CryptoKey, name: string, stored: string): Promise<JournalEntry> {
  const [iv, encrypted] = stored.split(".");
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(iv), additionalData: encoder.encode(name) },
    key, fromBase64(encrypted),
  );
  return JSON.parse(new TextDecoder().decode(bytes)) as JournalEntry;
}

export async function readJournalEntry(key: CryptoKey, studentId: string, attemptId: string): Promise<JournalEntry | null> {
  const name = await entryName(studentId, attemptId);
  const stored = window.localStorage.getItem(name);
  return stored === null ? null : decryptEntry(key, name, stored);
}

async function mergeJournalEntry(key: CryptoKey, name: string, entry: JournalEntry): Promise<void> {
  const storage = window.localStorage;
  const previous = storage.getItem(name);
  const saved = previous === null ? null : await decryptEntry(key, name, previous);
  if (saved?.rating != null && entry.rating !== null && saved.rating !== entry.rating) {
    throw new Error("Для этой попытки уже сохранена другая оценка.");
  }

  const rating = saved?.rating ?? entry.rating;
  const ratingTiming = saved?.rating != null ? saved.ratingTiming : entry.ratingTiming;
  const tokens = saved?.tokens ?? entry.tokens;
  const wholeWordMatch = saved?.wholeWordMatch ?? entry.wholeWordMatch;
  if (saved && saved.rating === rating && saved.tokens === tokens && saved.wholeWordMatch === wholeWordMatch) return;

  await encryptEntry(key, name, { ...(saved ?? entry), tokens, rating, ratingTiming, wholeWordMatch });
}

async function encryptEntry(key: CryptoKey, name: string, entry: JournalEntry) {
  // Only these fields belong on disk. A recorder may also have an audio Blob in memory.
  const { id, studentId, lessonId, wordId, word, position, recordedAt, tokens, rating, ratingTiming, wholeWordMatch } = entry;
  const payload = JSON.stringify({
    id, studentId, lessonId, wordId, word, position, recordedAt, tokens, rating, wholeWordMatch,
    ratingTiming: rating === null ? undefined : ratingTiming,
  });
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(name) },
    key, encoder.encode(payload),
  );
  window.localStorage.setItem(name, toBase64(iv) + "." + toBase64(new Uint8Array(encrypted)));
}

/** The player owns this freshly generated attempt ID and serializes its complete snapshots. */
export async function writeLiveJournalEntry(writingKey: CryptoKey, entry: JournalEntry) {
  await encryptEntry(writingKey, await entryName(entry.studentId, entry.id), entry);
}

const pendingWrites = new Map<string, Promise<void>>();

export async function saveJournalEntry(key: CryptoKey, entry: JournalEntry): Promise<void> {
  const name = await entryName(entry.studentId, entry.id);
  const write = () => mergeJournalEntry(key, name, entry);
  const locks = window.navigator?.locks;
  if (locks) return locks.request(name, write);

  // Browsers without Web Locks can still serialize updates within this tab.
  const previous = pendingWrites.get(name) ?? Promise.resolve();
  const pending = previous.then(write, write);
  pendingWrites.set(name, pending);
  try {
    await pending;
  } finally {
    if (pendingWrites.get(name) === pending) pendingWrites.delete(name);
  }
}

export async function readStudentJournal(key: CryptoKey, studentId: string): Promise<JournalEntry[]> {
  const storage = window.localStorage;
  const matching: JournalEntry[] = [];
  const records: { name: string; stored: string }[] = [];
  for (let index = 0; index < storage.length; index++) {
    const name = storage.key(index);
    if (name?.startsWith(prefix)) {
      const stored = storage.getItem(name);
      if (stored === null) throw new Error("Не удалось прочитать запись журнала.");
      records.push({ name, stored });
    }
  }
  for (const { name, stored } of records) {
    const entry = await decryptEntry(key, name, stored);
    if (entry.studentId === studentId) matching.push(entry);
  }
  return matching.sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
}
