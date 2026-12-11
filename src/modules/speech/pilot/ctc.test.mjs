import { expect, it } from "vitest";

import { decodePhonemes } from "../../../../public/phoneme-pilot/ctc.mjs";

it("collapses repeats before removing CTC blanks and preserves whole IPA tokens", () => {
  const vocab = ["<pad>", "<s>", "</s>", "<unk>", "rʲ", "ɐ"];
  const best = [1, 4, 4, 0, 4, 5, 5, 3, 2];
  const data = Float32Array.from(best.flatMap((id) => vocab.map((_, i) => i === id ? -1 : -2)));
  expect(decodePhonemes({ data, dims: [1, best.length, vocab.length] }, vocab)).toEqual(["rʲ", "rʲ", "ɐ"]);
});
