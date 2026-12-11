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

it.each([
  { room: 0.001, speech: 0.008 },
  { room: 0.018, speech: 0.070 },
])("ends after speech falls back to the room level ($room)", ({ room, speech }) => {
  const ended = detectEndOfWord();
  for (let t = 0; t < 300; t += 40) expect(ended(0, t)).toBe(false);
  for (let t = 320; t < 1600; t += 40) expect(ended(room, t)).toBe(false);
  for (let t = 1600; t <= 2040; t += 40) expect(ended(speech, t)).toBe(false);
  for (let t = 2080; t < 2680; t += 40) expect(ended(room, t)).toBe(false);
  expect(ended(room, 2720)).toBe(true);
});

it("hears a word that starts as soon as the microphone opens", () => {
  const ended = detectEndOfWord();
  for (let t = 0; t <= 240; t += 40) expect(ended(0.06, t)).toBe(false);
  expect(ended(0, 900)).toBe(true);
});
