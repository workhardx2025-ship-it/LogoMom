import { expect, it } from "vitest";
import { detectEndOfWord } from "./end-of-word";

it("waits for speech, ignores a click and tolerates pauses within a word", () => {
  const ended = detectEndOfWord();
  expect(ended(0, 1000)).toBe(false);
  expect(ended(0.2, 1020)).toBe(false);
  expect(ended(0, 1900)).toBe(false);
  for (const t of [2000, 2040, 2080, 2120]) expect(ended(0.05, t)).toBe(false);
  expect(ended(0, 2450)).toBe(false);
  expect(ended(0.04, 2500)).toBe(false);
  expect(ended(0.002, 3100)).toBe(false);
  expect(ended(0.002, 3180)).toBe(true);
});
