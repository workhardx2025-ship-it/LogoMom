import { describe, expect, it } from "vitest";

import vocabulary from "../../../public/phoneme-pilot/vocab.json";
import catalog from "../content/words.json";
import { matchesPilotWord } from "./pilot-word-match";

const referenceReadings: Record<string, string> = {
  ryba: "r ɨ b ə",
  roza: "r o z ə",
  raketa: "r ɐ kʲ e t ə",
  robot: "r o b ə t",
  raduga: "r a d ʊ ɡ ə",
  grusha: "ɡ r u ʂ ə",
  tigr: "tʲ i ɡ r",
  baraban: "b ə r ɐ b a n",
  korova: "k ɐ ɾ o v ə",
  parovoz: "p ə r ɐ v o s",
  topor: "t ɐ p o r",
  muravey: "m ʊ r ɐ vʲ e j",
};

describe("pilot word rewards", () => {
  it("covers every exercise in the dictionary", () => {
    expect(Object.keys(referenceReadings).sort()).toEqual(catalog.map(({ id }) => id).sort());
  });

  it.each(Object.entries(referenceReadings))("recognizes %s only on its own card", (id, reading) => {
    const tokens = reading.split(" ");
    expect(tokens.every((token) => Object.hasOwn(vocabulary, token))).toBe(true);
    for (const word of catalog) {
      expect(matchesPilotWord(word.id, tokens)).toBe(word.id === id);
    }
    for (const [index] of tokens.entries()) {
      expect(matchesPilotWord(id, tokens.filter((_, offset) => offset !== index))).toBe(false);
    }
    for (const replacement of ["ɹ", "ʁ", "rʲ", "l", "<unk>"]) {
      const substituted = tokens.map((token) => token === "r" || token === "ɾ" ? replacement : token);
      expect(matchesPilotWord(id, substituted)).toBe(false);
    }
    expect(matchesPilotWord(id, [...tokens, ...tokens])).toBe(false);
  });

  it.each([
    ["ryba", ["r", "ɨ", "b", "ə"]],
    ["korova", ["k", "ɐ", "ɾ", "o", "v", "ə"]],
    ["topor", ["t", "ɐ", "p", "ɔ", "r"]],
    ["ryba", ["r", "iː", "v", "a"]],
    ["korova", ["ɡ", "a", "r", "o", "v", "a"]],
    ["korova", ["ɡ", "a", "ɾ", "oː", "v", "ə"]],
    ["topor", ["d", "a", "p", "o", "r"]],
    ["roza", ["ɾ", "ɔː", "z", "a"]],
    ["raketa", ["r", "a", "k", "ɛː", "t̪", "a"]],
    ["grusha", ["ɡ", "ɾ", "uː", "ʃ", "a"]],
    ["muravey", ["m", "u", "r", "a", "v", "eɪ"]],
  ] as const)("recognizes the full %s sequence %j", (id, tokens) => {
    expect(matchesPilotWord(id, tokens)).toBe(true);
  });

  it.each([
    ["ryba", ["r", "r", "i", "b", "a"]],
    ["korova", ["k", "ɐ", "ɾ", "r", "o", "v", "ə"]],
    ["topor", ["t", "ɐ", "p", "o", "r", "ɾ", "r"]],
  ] as const)("accepts adjacent hard-r labels for %s and preserves the transcript", (id, tokens) => {
    expect(matchesPilotWord(id, Object.freeze(tokens))).toBe(true);
  });

  it.each([
    ["unknown", ["r", "o", "z", "ə"]],
    ["roza", ["r", "o", "z", "e"]],
    ["robot", ["ʌ", "r", "oː", "v", "ʌ", "t"]],
    ["grusha", ["ɡ", "r", "o", "ʃ", "ɛ"]],
    ["tigr", ["ts", "iː", "ɡ", "ə"]],
    ["muravey", ["m", "u", "r", "a", "v", "e"]],
    ["ryba", []],
    ["ryba", ["r"]],
    ["ryba", ["r", "o", "z", "ə"]],
    ["ryba", ["r", "r", "o", "z", "ə"]],
    ["ryba", ["r", "i", "r", "b", "a"]],
    ["ryba", ["r", "r", "i", "b", "b", "a"]],
    ["korova", ["r", "r", "k", "a", "o", "v", "a"]],
    ["topor", ["t", "a", "p", "o", "r", "ʁ"]],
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
