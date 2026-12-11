import { describe, expect, it } from "vitest";

import { matchesPilotWord } from "./pilot-word-match";

describe("pilot word rewards", () => {
  it.each([
    ["ryba", ["r", "ɨ", "b", "ə"]],
    ["korova", ["k", "ɐ", "ɾ", "o", "v", "ə"]],
    ["topor", ["t", "ɐ", "p", "ɔ", "r"]],
    ["ryba", ["r", "iː", "v", "a"]],
    ["korova", ["ɡ", "a", "r", "o", "v", "a"]],
    ["topor", ["d", "a", "p", "o", "r"]],
  ] as const)("recognizes the full %s sequence %j", (id, tokens) => {
    expect(matchesPilotWord(id, tokens)).toBe(true);
  });

  it.each([
    ["roza", ["r", "o", "z", "ə"]],
    ["ryba", []],
    ["ryba", ["r"]],
    ["ryba", ["r", "o", "z", "ə"]],
    ["ryba", ["r", "ɨ", "b"]],
    ["ryba", ["ɹ", "iː", "v", "a"]],
    ["ryba", ["rʲ", "ɨ", "b", "ə"]],
    ["ryba", ["r", "ɨ", "b", "ə", "r", "ɨ", "b", "ə"]],
    ["korova", ["k", "a", "l", "o", "v", "a"]],
    ["korova", ["k", "a", "r", "v", "o", "a"]],
    ["korova", ["k", "a", "r", "o", "n", "a"]],
    ["topor", ["t", "a", "p", "o", "ʁ"]],
    ["topor", ["d", "a", "m", "p", "o", "r"]],
    ["topor", ["r", "ɨ", "b", "ə"]],
  ] as const)("withholds a reward for %s on %j", (id, tokens) => {
    expect(matchesPilotWord(id, tokens)).toBe(false);
  });
});
