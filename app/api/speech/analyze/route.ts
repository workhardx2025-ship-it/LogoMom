import { NextResponse } from "next/server";

import { getWordById } from "@/src/modules/content/word-repository";
import { evaluatePronunciation } from "@/src/modules/pronunciation-rules/evaluate";
import { SPEECH_OUTCOMES, type SpeechOutcome } from "@/src/modules/speech/contracts";
import { prototypeSpeechAnalyzer } from "@/src/modules/speech/server/mock-speech-analyzer";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

export async function POST(request: Request) {
  const formData = await request.formData();
  const wordId = formData.get("wordId");
  const audio = formData.get("audio");
  const simulation = formData.get("simulation");
  const rawDurationMs = formData.get("durationMs");

  if (typeof wordId !== "string") {
    return NextResponse.json({ error: "wordId is required" }, { status: 400 });
  }

  const word = getWordById(wordId);
  if (!word) {
    return NextResponse.json({ error: "Unknown word" }, { status: 404 });
  }

  const audioBytes = audio instanceof File ? audio.size : 0;
  if (audioBytes > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Audio file is too large" }, { status: 413 });
  }

  const durationMs =
    typeof rawDurationMs === "string" && Number.isFinite(Number(rawDurationMs))
      ? Math.max(0, Number(rawDurationMs))
      : 0;
  const simulatedOutcome =
    typeof simulation === "string" &&
    SPEECH_OUTCOMES.includes(simulation as SpeechOutcome)
      ? (simulation as SpeechOutcome)
      : undefined;
  const analysis = await prototypeSpeechAnalyzer.analyze({
    expectedWord: word.word,
    targetPhoneme: word.targetPhoneme,
    audioBytes,
    durationMs,
    mimeType: audio instanceof File ? audio.type : "application/octet-stream",
    simulatedOutcome,
  });
  const decision = evaluatePronunciation(analysis, word.rules);

  return NextResponse.json({
    wordId,
    analysis,
    decision,
    analyzedAt: new Date().toISOString(),
    capabilities: {
      pronunciationRecognition: false,
      audioQualityCheck: true,
      manualSimulation: true,
    },
  });
}
