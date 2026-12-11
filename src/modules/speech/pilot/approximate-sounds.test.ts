import { expect, it } from "vitest";
import { approximateSounds } from "./approximate-sounds";

it("reads the actual sequence even if it differs from the prompted word", () => {
  expect(approximateSounds(["ɡ", "a", "r", "o", "v", "a"])).toBe("г · а · р · о · в · а");
  expect(approximateSounds(["ɹ", "iː", "v", "a"])).toBe("р-подобный · и · в · а");
  expect(approximateSounds(["rʲ"])).toBe("рь");
  expect(approximateSounds(["r", "??"])).toBeNull();
  expect(approximateSounds([])).toBeNull();
});
