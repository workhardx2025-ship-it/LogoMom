// Each slot represents a sound in the expected word.
type WordPattern = readonly (readonly string[])[];

const hardR = ["r", "ɾ"];
const unstressedA = ["ə", "ɐ", "a", "ɑ"];
const unstressedO = [...unstressedA, "o"];
const stressedA = ["a", "aː", "ɑ", "ɑː", "ä"];
const stressedO = ["o", "oː", "ɔ", "ɔː"];
const stressedE = ["e", "eː", "ɛ", "ɛː", "e̞"];
const vowelU = ["u", "uː", "ʊ"];
const hardT = ["t", "t̪"];

const patterns = new Map<string, readonly WordPattern[]>([
  ["ryba", [
    [hardR, ["ɨ", "ɨː", "i", "iː", "ɪ"], ["b"], unstressedA],
    // Alternate sequences from the pilot model on Russian reference recordings.
    [hardR, ["i", "iː"], ["v"], ["a"]],
  ]],
  ["roza", [
    [hardR, stressedO, ["z"], unstressedA],
  ]],
  ["raketa", [
    [hardR, unstressedA, ["kʲ", "k"], stressedE, hardT, unstressedA],
  ]],
  ["robot", [
    [hardR, stressedO, ["b"], unstressedO, hardT],
  ]],
  ["raduga", [
    [hardR, stressedA, ["d"], vowelU, ["ɡ"], unstressedA],
  ]],
  ["grusha", [
    [["ɡ"], hardR, vowelU, ["ʂ", "ʃ"], unstressedA],
  ]],
  ["tigr", [
    [["tʲ", "t"], ["i", "iː", "ɪ"], ["ɡ"], hardR],
  ]],
  ["baraban", [
    [["b"], unstressedA, hardR, unstressedA, ["b"], stressedA, ["n"]],
  ]],
  ["korova", [
    [["k"], unstressedO, hardR, stressedO, ["v"], unstressedA],
    [["ɡ"], ["a"], hardR, ["o"], ["v"], ["a"]],
    [["ɡ"], ["a"], hardR, ["o", "oː"], ["v"], ["ə"]],
  ]],
  ["parovoz", [
    [["p"], unstressedA, hardR, unstressedO, ["v"], stressedO, ["s", "s̪"]],
  ]],
  ["topor", [
    [hardT, unstressedO, ["p"], stressedO, hardR],
    [["d"], ["a"], ["p"], ["o"], hardR],
  ]],
  ["muravey", [
    [["m"], vowelU, hardR, unstressedA, ["vʲ", "v"], stressedE, ["j"]],
    [["m"], vowelU, hardR, unstressedA, ["vʲ", "v"], ["eɪ"]],
  ]],
]);

export function matchesPilotWord(wordId: string, rawTokens: readonly string[]): boolean {
  const candidates = patterns.get(wordId);
  if (!candidates) return false;
  // CTC can split a sustained «р» into adjacent trill or tap labels.
  // Keep the original transcript for the adult and journal.
  const sounds = rawTokens.filter((token, index) =>
    index === 0 || !hardR.includes(token) || !hardR.includes(rawTokens[index - 1])
  );
  return candidates.some((pattern) =>
    sounds.length === pattern.length &&
    pattern.every((allowed, index) => allowed.includes(sounds[index]))
  );
}
