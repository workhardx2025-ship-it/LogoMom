import { expect, it } from "vitest";

import { getExtendedTestWords, parseTestWords } from "./test-word-list";
import { getAllWords } from "./word-repository";

it("keeps all prepared cards first and includes each usable dictated word once", () => {
  const extended = getExtendedTestWords();
  const prepared = getAllWords();
  expect(extended.slice(0, prepared.length)).toEqual(prepared);
  expect(new Set(extended.map((entry) => entry.id)).size).toBe(extended.length);
  expect(new Set(extended.map((entry) => entry.word)).size).toBe(extended.length);
  expect(extended.map((entry) => entry.word)).toEqual(expect.arrayContaining(["рак", "тёрка", "шахтёр", "охрана"]));
  expect(extended.some((entry) => entry.word === "культура" || entry.word === "тербос")).toBe(false);
  expect(extended.length).toBeGreaterThan(200);
});

it("recognizes catalog words and offers other Russian words for adult review", () => {
  const { words, invalid } = parseTestWords("Ры́ба, ма́ма; сине‑зелёный.\nРЫБА ёлка Е\u0308ЛКА, рак");
  expect(invalid).toEqual([]);
  expect(words.map((entry) => entry.word)).toEqual(["рыба", "мама", "сине-зелёный", "ёлка", "рак"]);
  expect(words[0]).toEqual(getAllWords().find(({ word }) => word === "рыба"));
  expect(words[1]).toMatchObject({ id: "custom:мама", targetPosition: null, targetPhoneme: "", rules: { mode: "full_word" } });
  expect(words.at(-1)).toEqual(getExtendedTestWords().find(({ word }) => word === "рак"));
});

it("keeps a report of invalid tokens and accepts an empty list", () => {
  expect(parseTestWords("  ,;\n")).toEqual({ words: [], invalid: [] });
  const { words, invalid } = parseTestWords("ёлка р0за, tree; -лес, дом--лес");
  expect(words.map(({ word }) => word)).toEqual(["ёлка"]);
  expect(invalid).toEqual(["р0за", "tree", "-лес", "дом--лес"]);
});
