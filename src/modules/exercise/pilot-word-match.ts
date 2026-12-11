// Each slot is one decoded CTC token. A match accounts for the whole recording.
type WordPattern = readonly (readonly string[])[];

const hardR = ["r", "ɾ"];
const unstressedA = ["ə", "ɐ", "a", "ɑ"];
const pretonicO = ["ɐ", "a", "ɑ", "ə", "o"];
const stressedO = ["o", "oː", "ɔ", "ɔː"];

const patterns = new Map<string, readonly WordPattern[]>([
  ["ryba", [
    [hardR, ["ɨ", "ɨː", "i", "iː", "ɪ"], ["b"], unstressedA],
    // Alternate sequences from the pilot model on Russian reference recordings.
    [hardR, ["i", "iː"], ["v"], ["a"]],
  ]],
  ["korova", [
    [["k"], pretonicO, hardR, stressedO, ["v"], unstressedA],
    [["ɡ"], ["a"], hardR, ["o"], ["v"], ["a"]],
  ]],
  ["topor", [
    [["t", "t̪"], pretonicO, ["p"], stressedO, hardR],
    [["d"], ["a"], ["p"], ["o"], hardR],
  ]],
]);

export function matchesPilotWord(wordId: string, rawTokens: readonly string[]): boolean {
  const candidates = patterns.get(wordId);
  return candidates?.some((pattern) =>
    rawTokens.length === pattern.length &&
    pattern.every((allowed, index) => allowed.includes(rawTokens[index]))
  ) ?? false;
}
