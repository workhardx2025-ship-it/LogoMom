import type { EvaluationMode } from "@/src/modules/content/types";
import type { SpeechAnalysis, SpeechOutcome } from "@/src/modules/speech/contracts";

export type EvaluationRules = {
  mode: EvaluationMode;
  minimumTargetScore: number;
  minimumWordScore?: number;
};

export type PronunciationDecision = {
  status: SpeechOutcome;
  accepted: boolean;
  reason:
    | "accepted"
    | "manual_retry"
    | "pronunciation_not_evaluated"
    | "audio_missing"
    | "audio_too_short"
    | "audio_too_small"
    | "audio_quality_error";
};

export function evaluatePronunciation(
  analysis: SpeechAnalysis,
  _rules: EvaluationRules,
): PronunciationDecision {
  void _rules;

  if (analysis.outcome === "accepted") {
    return { status: "accepted", accepted: true, reason: "accepted" };
  }

  if (analysis.outcome === "retry") {
    return { status: "retry", accepted: false, reason: "manual_retry" };
  }

  if (analysis.outcome === "uncertain") {
    return {
      status: "uncertain",
      accepted: false,
      reason: "pronunciation_not_evaluated",
    };
  }

  const qualityReasons = {
    missing: "audio_missing",
    too_short: "audio_too_short",
    too_small: "audio_too_small",
    ok: "audio_quality_error",
  } as const;

  return {
    status: "audio_error",
    accepted: false,
    reason: qualityReasons[analysis.diagnostics.audioQuality],
  };
}
