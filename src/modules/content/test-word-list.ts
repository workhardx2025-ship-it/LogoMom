import candidates from "./candidate-words.json";
import type { WordExercise } from "./types";
import { getAllWords } from "./word-repository";

const russianWord = /^[а-яё]+(?:-[а-яё]+)*$/u;
const catalogByWord = new Map(getAllWords().map((entry) => [entry.word, entry]));

function exerciseFor(word: string): WordExercise {
  return catalogByWord.get(word) ?? {
    id: `custom:${word}`,
    word,
    theme: "Тестовое занятие",
    targetPhoneme: "",
    targetPosition: null,
    rewardSymbol: "⭐",
    prompt: "Произнеси слово целиком.",
    rules: { mode: "full_word", minimumTargetScore: 0 },
  };
}

export function getExtendedTestWords(): WordExercise[] {
  // The source is the family's dictated list in docs/project-materials/ideas_1.txt.
  const words = new Set([...catalogByWord.keys(), ...candidates]);
  return Array.from(words, exerciseFor);
}

export function parseTestWords(text: string): { words: WordExercise[]; invalid: string[] } {
  const words: WordExercise[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const token of text.split(/[\s,;.]+/u)) {
    const word = token.normalize("NFC").toLowerCase().replace(/\u0301/gu, "").replace(/[‐‑]/gu, "-");
    if (!word || seen.has(word)) continue;
    seen.add(word);
    if (russianWord.test(word)) words.push(exerciseFor(word));
    else invalid.push(token);
  }
  return { words, invalid };
}
