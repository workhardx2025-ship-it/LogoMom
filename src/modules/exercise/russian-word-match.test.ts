import { describe, expect, it } from "vitest";

import { matchesRussianWord } from "./russian-word-match";

describe("whole Russian words without a curated pronunciation", () => {
  it.each([
    ["МАМА", "m a m ə"],
    ["кот", "k o t"],
    ["дом", "d ɔː m"],
    ["рак", "r ɾ a k"],
    ["ручка", "r u tɕ k ə"],
    ["кран", "k ɾ a n"],
    ["вода", "v ɐ d a"],
    ["часы", "tɕ ɐ s ɨ"],
    ["гриб", "ɡ rʲ i p"],
    ["дубки", "d ʊ p kʲ i"],
    ["соль", "s o lʲ"],
    ["лук", "ɫ u k"],
    ["люк", "l ʲ u k"],
    ["ёлка", "j ɔː l k ə"],
    ["мёд", "mʲ o t"],
    ["май", "m a j"],
    ["маяк", "m ɐ ja k"],
    ["юла", "ju l a"],
    ["семья", "sʲ ɪ mʲ j a"],
    ["съёмка", "s j o m k ə"],
    ["жираф", "ʐ ɨ r a f"],
    ["молоко", "m ə l ɐ k o"],
    ["Орёл", "ɐ rʲ o l"],
    ["кто-то", "k t o t ə"],
    ["диван-кровать", "dʲ ɪ v a n k r ɐ v a tʲ"],
  ])("matches the complete reading of %s (%s)", (word, ipa) => {
    expect(matchesRussianWord(word, ipa.split(" "))).toBe(true);
  });

  it.each([
    ["мама", ""], ["мама", "r"], ["мама", "a m a"], ["мама", "m a m"],
    ["мама", "m a p a"], ["мама", "m a m ə m a m ə"], ["мама", "m ə m ə"],
    ["мама", "m a <unk> ə"], ["мама", "m a m ə <pad>"], ["мама", "m a m ɹ"],
    ["кот", "k a t"], ["кот", "k o d"], ["кот", "r k o t"], ["кот", "k o t r"],
    ["рак", "ʁ a k"], ["рак", "ɹ a k"], ["рак", "rʲ a k"], ["рак", "r a l"],
    ["лук", "lʲ u k"], ["люк", "l u k"], ["соль", "s o l"],
    ["мёд", "mʲ ɐ t"], ["ёлка", "j ɐ l k a"], ["ёлка", "o l k ə"],
    ["май", "m a"], ["молоко", "m ə l ə k ə"], ["семья", "sʲ ɪ mʲ a"],
    ["ъкот", "k o t"], ["кът", "k t"], ["раk", "r a k"], ["", ""],
    ["диван-кровать", "k r ɐ v a tʲ"], ["кто-то", "k t o"], ["кот-", "k o t"],
  ])("withholds a match for %s on [%s]", (word, ipa) => {
    expect(matchesRussianWord(word, ipa ? ipa.split(" ") : [])).toBe(false);
  });
});
