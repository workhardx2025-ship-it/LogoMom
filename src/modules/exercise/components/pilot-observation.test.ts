import { describe, expect, it } from "vitest";

import { describePilotPosition } from "./pilot-observation";

describe("pilot observations", () => {
  it("reports an r at the expected edge only", () => {
    const phonemes = ["r", "ɨ", "b", "ə"];
    expect(describePilotPosition(phonemes, "начало")).toContain("отметила «р» ([r])");
    expect(describePilotPosition(phonemes, "конец")).toContain("не выдала");
    expect(describePilotPosition(["t", "ɐ", "p", "o", "ɾ"], "конец")).toContain("отметила «р» ([ɾ])");
  });

  it("checks interior labels without assigning individual letters to frames", () => {
    expect(describePilotPosition(["k", "ɐ", "ɾ", "o", "v", "ə"], "середина")).toContain("отметила «р» ([ɾ])");
    expect(describePilotPosition(["r", "ɑ", "ɾ"], "середина")).toContain("не выдала");
  });

  it("preserves uncertainty on empty or very short sequences and distinct IPA tokens", () => {
    expect(describePilotPosition([], "начало")).toBe("Модель не выделила звуков.");
    expect(describePilotPosition(["ɾ", "ə"], "середина")).toContain("трудно сравнить");
    expect(describePilotPosition(["rʲ", "ɨ", "b", "ə"], "начало")).toContain("не выдала");
  });
});
