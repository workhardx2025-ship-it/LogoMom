// A reading aid for the transcribed sounds, with no reference to the exercise word.
const letters: Readonly<Record<string, string>> = {
  a: "а", "ɐ": "а", "ɑ": "а", "ʌ": "а", e: "э", "ɛ": "э", "ə": "э",
  i: "и", "ɪ": "и", "ɨ": "ы", o: "о", "ɔ": "о", u: "у", "ʊ": "у",
  b: "б", v: "в", "ɡ": "г", d: "д", "ʒ": "ж", "ʐ": "ж", z: "з",
  j: "й", k: "к", l: "л", "ɫ": "л", m: "м", n: "н", p: "п",
  r: "р", "ɾ": "р", "ɹ": "р-подобный", "ʁ": "горловой р",
  s: "с", t: "т", f: "ф", x: "х", ts: "ц", "tɕ": "ч",
  "tʃ": "ч", "ʃ": "ш", "ʂ": "ш", "ɕ": "щ",
};

export function approximateSounds(tokens: string[]): string | null {
  if (!tokens.length) return null;
  const result: string[] = [];
  for (const token of tokens) {
    const base = token.replace(/[ːʲ]+$/u, "");
    if (!Object.hasOwn(letters, base)) return null;
    result.push(letters[base] + (token.endsWith("ʲ") ? "ь" : ""));
  }
  return result.join(" · ");
}
