// A conservative fallback for words without a curated pronunciation.
// Compare all sounds in order; an unfamiliar pronunciation goes to adult review.
const vowels: Readonly<Record<string, string>> = {
  а: "a", я: "a", о: "o", ё: "o", э: "e", е: "e", у: "u", ю: "u", ы: "ɨ", и: "i",
};
const consonants: Readonly<Record<string, string>> = {
  б: "b", в: "v", г: "ɡ", д: "d", ж: "ʐ", з: "z", й: "j", к: "k", л: "l",
  м: "m", н: "n", п: "p", р: "r", с: "s", т: "t", ф: "f", х: "x", ц: "ts",
  ч: "tɕ", ш: "ʂ", щ: "ɕ",
};
const devoiced: Readonly<Record<string, string>> = { b: "p", v: "f", ɡ: "k", d: "t", ʐ: "ʂ", z: "s" };
const ipaAliases: Readonly<Record<string, string>> = {
  "ɾ": "r", "ɑ": "a", "ä": "a", "ɔ": "o", "o̞": "o", "ɛ": "e", "e̞": "e",
  "ʊ": "u", "ʃ": "ʂ", "ʒ": "ʐ", "tʃ": "tɕ", "t̪": "t", "s̪": "s",
  "ɫ": "l", "ʎ": "lʲ", "ɲ": "nʲ",
};

function transcribedSounds(tokens: readonly string[]): string[] {
  const sounds: string[] = [];
  for (const token of tokens) {
    const simple = token.normalize("NFC").replace(/ː$/u, "");
    if (simple === "ʲ" && sounds.length > 0) {
      sounds[sounds.length - 1] += "ʲ";
    } else if (simple === "ja" || simple === "ju") {
      sounds.push("j", simple.slice(1));
    } else {
      const sound = ipaAliases[simple] ?? simple;
      if (sound === "r" && sounds.at(-1) === "r") continue;
      sounds.push(sound);
    }
  }
  return sounds;
}

function vowelMatches(letter: string, sound: string, stressed: boolean, afterHardSibilant: boolean): boolean {
  const vowel = letter === "и" && afterHardSibilant ? "ɨ" : vowels[letter];
  if (sound === vowel) return true;
  if (stressed) return false;
  if (vowel === "a" || vowel === "o") {
    if (sound === "ɐ" || sound === "ə" || sound === "ʌ" || sound === "a") return true;
  }
  return (letter === "е" || letter === "я" || letter === "и" && !afterHardSibilant)
    && (sound === "ɪ" || sound === "i");
}

function matchedEnd(word: string, sounds: readonly string[], stress: number, start: number): number {
  let index = start;
  for (let i = 0; i < word.length; i++) {
    const letter = word[i];
    const previous = word[i - 1] ?? "";
    const next = word[i + 1] ?? "";
    if (letter === "ъ" || letter === "ь") {
      if (!consonants[previous]) return -1;
      if (letter === "ъ" && !/^[еёюя]$/u.test(next)) return -1;
      continue;
    }
    if (vowels[letter]) {
      const iotated = /[еёюя]/u.test(letter) && (i === 0 || vowels[previous] || /[ьъ]/u.test(previous));
      const separatedI = letter === "и" && previous === "ь";
      if ((iotated || separatedI) && sounds[index++] !== "j") return -1;
      if (!vowelMatches(letter, sounds[index++], i === stress, /[жшц]/u.test(previous))) return -1;
    } else {
      let base = consonants[letter];
      // Final devoicing also applies before a final soft sign (e.g. «медведь»).
      if (!next || next === "ь" && i + 2 === word.length || /[кпстфхцчшщ]/u.test(next)) {
        base = devoiced[base] ?? base;
      }
      const soft = /[бвгдзклмнпрстфх]/u.test(letter) && /[еёиюяь]/u.test(next);
      if (sounds[index++] !== (soft ? base + "ʲ" : base)) return -1;
    }
  }
  return index;
}

function matchPart(part: string, sounds: readonly string[], start: number): number {
  // Ё identifies the stressed syllable. Otherwise require a full vowel at one
  // possible stress position; accept reductions only in the remaining syllables.
  const yo = part.indexOf("ё");
  if (yo !== -1) return matchedEnd(part, sounds, yo, start);
  for (let i = 0; i < part.length; i++) {
    if (!vowels[part[i]]) continue;
    const end = matchedEnd(part, sounds, i, start);
    if (end !== -1) return end;
  }
  if (start > 0 && ["то", "ка", "ли"].includes(part)) return matchedEnd(part, sounds, -1, start);
  return -1;
}

export function matchesRussianWord(word: string, tokens: readonly string[]): boolean {
  const normalized = word.trim().toLowerCase().normalize("NFC");
  if (!/^[а-яё]+(-[а-яё]+)*$/u.test(normalized)) return false;
  const sounds = transcribedSounds(tokens);
  let start = 0;
  for (const part of normalized.split("-")) {
    start = matchPart(part, sounds, start);
    if (start === -1) return false;
  }
  return start === sounds.length;
}
