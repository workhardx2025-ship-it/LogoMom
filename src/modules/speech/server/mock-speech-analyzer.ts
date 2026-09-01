import type {
  AnalyzeSpeechInput,
  AudioQuality,
  SpeechAnalysis,
  SpeechAnalyzer,
  SpeechOutcome,
} from "../contracts";

export const MIN_AUDIO_BYTES = 800;
export const MIN_AUDIO_DURATION_MS = 450;

const simulationMessages: Record<SpeechOutcome, string> = {
  accepted: "Тестовый результат: взрослый отметил произношение как принятое.",
  retry: "Тестовый результат: взрослый просит повторить слово.",
  uncertain: "Тестовый результат: решение оставлено взрослому.",
  audio_error: "Тестовый результат: запись нельзя оценить.",
};

function getAudioQuality(input: AnalyzeSpeechInput): AudioQuality {
  if (input.audioBytes <= 0) return "missing";
  if (input.durationMs < MIN_AUDIO_DURATION_MS) return "too_short";
  if (input.audioBytes < MIN_AUDIO_BYTES) return "too_small";
  return "ok";
}

function createAnalysis(
  input: AnalyzeSpeechInput,
  outcome: SpeechOutcome,
  audioQuality: AudioQuality,
  message: string,
): SpeechAnalysis {
  return {
    outcome,
    analyzer: input.simulatedOutcome ? "manual-simulation-v1" : "audio-presence-v1",
    recognizedWord: null,
    confidence: null,
    overallScore: null,
    targetPhoneme: { phoneme: input.targetPhoneme, score: null },
    issues: [],
    message,
    diagnostics: {
      prototypeOnly: true,
      pronunciationChecked: false,
      source: input.simulatedOutcome ? "manual_simulation" : "microphone",
      audioBytes: input.audioBytes,
      durationMs: input.durationMs,
      mimeType: input.mimeType,
      audioQuality,
    },
  };
}

export const prototypeSpeechAnalyzer: SpeechAnalyzer = {
  async analyze(input) {
    const audioQuality = getAudioQuality(input);

    if (input.simulatedOutcome) {
      return createAnalysis(
        input,
        input.simulatedOutcome,
        input.simulatedOutcome === "audio_error" ? "missing" : audioQuality,
        simulationMessages[input.simulatedOutcome],
      );
    }

    if (audioQuality !== "ok") {
      const message =
        audioQuality === "missing"
          ? "Запись не получена. Проверьте микрофон и попробуйте ещё раз."
          : audioQuality === "too_short"
            ? "Запись слишком короткая. Нажмите кнопку и произнесите слово целиком."
            : "В записи слишком мало аудиоданных. Попробуйте говорить ближе к микрофону.";

      return createAnalysis(input, "audio_error", audioQuality, message);
    }

    return createAnalysis(
      input,
      "uncertain",
      audioQuality,
      "Запись получена. В прототипе произношение не проверяется — результат подтверждает взрослый.",
    );
  },
};

// Kept as an alias so early prototype imports do not break.
export const mockSpeechAnalyzer = prototypeSpeechAnalyzer;
