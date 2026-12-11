import type { WordExercise } from "../../content/types";
import { observePilotPosition } from "../../exercise/components/pilot-observation";

export type PilotRating = "clear" | "repeat" | "unsure";

export const pilotRatingLabels: Record<PilotRating, string> = {
  clear: "Слышу чёткий «р»",
  repeat: "Стоит повторить",
  unsure: "Затрудняюсь оценить",
};

export type JournalEntry = {
  id: string;
  studentId: string;
  lessonId?: string;
  wordId: string;
  word: string;
  position: WordExercise["targetPosition"];
  recordedAt: string;
  rating: PilotRating;
  tokens: string[] | null;
};

export function comparisonStatus(entry: JournalEntry): "agree" | "disagree" | "inconclusive" {
  if (entry.rating === "unsure" || entry.tokens === null) return "inconclusive";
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

export async function saveJournalEntry(key: CryptoKey, entry: JournalEntry): Promise<void> {
  // Only these fields belong on disk. A recorder may also have an audio Blob in memory.
  const { id, studentId, lessonId, wordId, word, position, recordedAt, rating, tokens } = entry;
  const payload = JSON.stringify({ id, studentId, lessonId, wordId, word, position, recordedAt, rating, tokens });
  const name = await entryName(studentId, id);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(name) },
    key, encoder.encode(payload),
  );
  const storage = window.localStorage;
  const previous = storage.getItem(name);
  if (previous !== null) {
    const saved = await decryptEntry(key, name, previous);
    if (saved.rating !== rating) throw new Error("Для этой попытки уже сохранена другая оценка.");
    // A repeated initial save can finish after transcription. Keep the completed record.
    if (tokens === null) return;
  }
  storage.setItem(name, toBase64(iv) + "." + toBase64(new Uint8Array(encrypted)));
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
