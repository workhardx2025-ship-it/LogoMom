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

  it("explains repeated target labels only for a run at the expected position", () => {
    const hint = "игра считает их одним звуком «р»";
    expect(describePilotPosition(["r", "r", "i", "b", "a"], "начало")).toContain(hint);
    expect(describePilotPosition(["k", "a", "ɾ", "r", "ɾ", "o", "v", "a"], "середина")).toContain(hint);
    expect(describePilotPosition(["t", "a", "p", "o", "ɾ", "r"], "конец")).toContain(hint);
    expect(describePilotPosition(["r", "r", "r", "a", "r", "r"], "середина")).not.toContain(hint);
    expect(describePilotPosition(["r", "i", "r", "b", "a"], "начало")).not.toContain(hint);
    expect(describePilotPosition(["r", "rʲ", "i", "b", "a"], "начало")).not.toContain(hint);
  });
});
