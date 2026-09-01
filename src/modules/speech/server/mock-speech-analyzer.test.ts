import { describe, expect, it } from "vitest";

import { prototypeSpeechAnalyzer } from "./mock-speech-analyzer";

const baseInput = {
  expectedWord: "рыба",
  targetPhoneme: "р",
  audioBytes: 4_000,
  durationMs: 1_100,
  mimeType: "audio/webm",
};

describe("prototypeSpeechAnalyzer", () => {
  it("does not claim to check pronunciation in a real recording", async () => {
    const result = await prototypeSpeechAnalyzer.analyze(baseInput);

    expect(result.outcome).toBe("uncertain");
    expect(result.recognizedWord).toBeNull();
    expect(result.targetPhoneme.score).toBeNull();
    expect(result.diagnostics.pronunciationChecked).toBe(false);
  });

  it("reports a recording that is too short as an audio error", async () => {
    const result = await prototypeSpeechAnalyzer.analyze({ ...baseInput, durationMs: 150 });

    expect(result.outcome).toBe("audio_error");
    expect(result.diagnostics.audioQuality).toBe("too_short");
  });

  it.each(["accepted", "retry", "uncertain", "audio_error"] as const)(
    "supports the %s manual simulation",
    async (simulatedOutcome) => {
      const result = await prototypeSpeechAnalyzer.analyze({ ...baseInput, simulatedOutcome });

      expect(result.outcome).toBe(simulatedOutcome);
      expect(result.analyzer).toBe("manual-simulation-v1");
      expect(result.diagnostics.pronunciationChecked).toBe(false);
    },
  );
});
