import source from "./words.json";
import type { WordExercise } from "./types";

const words = source as WordExercise[];

export function getAllWords(): WordExercise[] {
  return words.slice();
}

export function getPrototypeWords(limit = 8): WordExercise[] {
  return words.slice(0, Math.max(0, limit));
}

export function getWordById(id: string): WordExercise | undefined {
  return words.find((word) => word.id === id);
}
