import { describe, expect, it } from "vitest";

import type { SpeechAnalysis } from "@/src/modules/speech/contracts";
import { evaluatePronunciation } from "./evaluate";

const analysis: SpeechAnalysis = {
  outcome: "uncertain",
  analyzer: "audio-presence-v1",
  recognizedWord: null,
  confidence: null,
  overallScore: null,
  targetPhoneme: { phoneme: "р", score: null },
  issues: [],
  message: "Запись получена, произношение не проверяется.",
  diagnostics: {
    prototypeOnly: true,
    pronunciationChecked: false,
    source: "microphone",
    audioBytes: 2_000,
    durationMs: 1_200,
    mimeType: "audio/webm",
    audioQuality: "ok",
  },
};

const rules = { mode: "target_only" as const, minimumTargetScore: 0.78 };

describe("evaluatePronunciation", () => {
  it("accepts only an explicit accepted outcome", () => {
    expect(evaluatePronunciation({ ...analysis, outcome: "accepted" }, rules)).toEqual({
      status: "accepted",
      accepted: true,
      reason: "accepted",
    });
  });

  it("keeps an adequate real recording uncertain", () => {
    expect(evaluatePronunciation(analysis, rules)).toEqual({
      status: "uncertain",
      accepted: false,
      reason: "pronunciation_not_evaluated",
    });
  });

  it("returns retry without inventing a pronunciation score", () => {
    expect(evaluatePronunciation({ ...analysis, outcome: "retry" }, rules)).toEqual({
      status: "retry",
      accepted: false,
      reason: "manual_retry",
    });
  });

  it("maps an audio quality problem to audio_error", () => {
    const audioError: SpeechAnalysis = {
      ...analysis,
      outcome: "audio_error",
      diagnostics: { ...analysis.diagnostics, audioQuality: "too_short" },
    };

    expect(evaluatePronunciation(audioError, rules)).toEqual({
      status: "audio_error",
      accepted: false,
      reason: "audio_too_short",
    });
  });
});
