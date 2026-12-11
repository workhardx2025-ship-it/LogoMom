"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import type { EvaluationMode, WordExercise } from "@/src/modules/content/types";
import { watchForEndOfWord } from "@/src/modules/exercise/end-of-word";
import { matchesPilotWord } from "@/src/modules/exercise/pilot-word-match";
import {
  appendSessionAttempt,
  type SessionAttempt,
} from "@/src/modules/exercise/session-log";
import { evaluatePronunciation } from "@/src/modules/pronunciation-rules/evaluate";
import type {
  SpeechAnalysis,
  SpeechOutcome,
} from "@/src/modules/speech/contracts";
import { isPilotWord } from "@/src/modules/speech/pilot/words";
import { prototypeSpeechAnalyzer } from "@/src/modules/speech/server/mock-speech-analyzer";

import { AdultPilotGate } from "./AdultPilotGate";
import { useModelReadiness } from "./ModelReadiness";
import { PilotComparison } from "./PilotComparison";
import { RewardPicture } from "./RewardPicture";
import { usePilotAttempt, type PilotAttempt } from "./use-pilot-attempt";
import styles from "./ExercisePlayer.module.css";

type Phase =
  | "ready"
  | "requesting"
  | "recording"
  | "analyzing"
  | "accepted"
  | "retry"
  | "uncertain"
  | "audio_error"
  | "finished";

type AnalyzeResponse = {
  wordId: string;
  analysis: SpeechAnalysis;
  decision: {
    status: SpeechOutcome;
    accepted: boolean;
    reason: string;
  };
};

export type ExerciseCompletion = {
  lessonId?: string;
  acceptedWords: number;
  skippedWords: number;
  attempts: number;
  completedAt: string;
};

type ExercisePlayerProps = {
  words: WordExercise[];
  childName?: string;
  lessonId?: string;
  studentId: string;
  lessonTitle?: string;
  targetSound?: string;
  mode?: "repeat" | "read";
  evaluationMode?: EvaluationMode;
  speechPilot?: boolean;
  onComplete?: (summary: ExerciseCompletion) => void;
};

type SessionStats = {
  acceptedWords: number;
  skippedWords: number;
  attempts: number;
};

const MAX_RECORDING_MS = 8_000;
const MIN_REWARD_DISPLAY_MS = 1_800;

function createAttemptId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `attempt-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function ExercisePlayer({
  words,
  childName = "Ученик",
  lessonId,
  studentId,
  lessonTitle,
  targetSound = "Р",
  mode = "repeat",
  evaluationMode = "target_only",
  speechPilot = false,
  onComplete,
}: ExercisePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionNumber, setSessionNumber] = useState(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const [error, setError] = useState<string | null>(null);
  const [latestAnalysis, setLatestAnalysis] = useState<SpeechAnalysis | null>(null);
  const pilot = usePilotAttempt(studentId, lessonId);
  const readiness = useModelReadiness(pilot.prewarm);
  const resultPanelRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const scrollAfterReward = useRef(false);
  const loggedRecording = useRef<string | null>(null);
  const [stats, setStats] = useState<SessionStats>({
    acceptedWords: 0,
    skippedWords: 0,
    attempts: 0,
  });
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const microphoneRequest = useRef<symbol | null>(null);
  const stopMeterRef = useRef<(() => void) | null>(null);
  const recordingStartedAtRef = useRef(0);
  const recordingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completionReportedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  const currentWord = words[currentIndex];
  const automaticWord = currentWord && isPilotWord(currentWord.id);
  const completed = phase === "finished";
  const busy = phase === "requesting" || phase === "recording" || phase === "analyzing";
  const completedWords = completed
    ? words.length
    : phase === "accepted"
      ? currentIndex + 1
      : currentIndex;
  const progress = (completedWords / Math.max(words.length, 1)) * 100;
  const resetAccess = pilot.resetAccess;
  const resetCredential = useCallback(() => {
    microphoneRequest.current = null;
    if (recorderRef.current) {
      recorderRef.current.onstop = null;
      if (recorderRef.current.state === "recording") recorderRef.current.stop();
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    stopMeterRef.current?.();
    if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
    resetAccess();
    setPhase((previous) => previous === "accepted" || previous === "finished" ? previous : "ready");
  }, [resetAccess]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const advanceAfterReward = useEffectEvent(() => {
    if (!pilot.enabled) pilot.clear();
    scrollAfterReward.current = true;
    moveNext();
  });

  useEffect(() => {
    if (phase !== "accepted") return;
    const panel = resultPanelRef.current;
    if (!document.activeElement?.closest("form, fieldset, audio")) {
      panel?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }

    // Let every part of the picture finish, and leave static rewards visible too.
    const animations = panel?.getAnimations?.({ subtree: true }) ?? [];
    let active = true;
    let timer: number;
    const displayTime = new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, MIN_REWARD_DISPLAY_MS);
    });
    void Promise.allSettled([displayTime, ...animations.map((animation) => animation.finished)]).then(() => {
      if (active) advanceAfterReward();
    });
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [phase, currentIndex]);

  useEffect(() => {
    if (!scrollAfterReward.current) return;
    scrollAfterReward.current = false;
    if (!document.activeElement?.closest("form, fieldset, audio")) {
      promptRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [phase, currentIndex]);

  useEffect(() => {
    if (phase !== "finished" || completionReportedRef.current) return;

    completionReportedRef.current = true;
    onCompleteRef.current?.({
      lessonId,
      acceptedWords: stats.acceptedWords,
      skippedWords: stats.skippedWords,
      attempts: stats.attempts,
      completedAt: new Date().toISOString(),
    });
  }, [lessonId, phase, stats]);

  useEffect(() => {
    return () => {
      microphoneRequest.current = null;
      stopMeterRef.current?.();
      if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
      if (recorderRef.current) recorderRef.current.onstop = null;
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function logAttempt(attempt: Omit<SessionAttempt, "id" | "createdAt">, recording?: PilotAttempt) {
    appendSessionAttempt({
      ...attempt,
      id: recording?.entry.id ?? createAttemptId(),
      createdAt: recording?.entry.recordedAt ?? new Date().toISOString(),
    });
    if (recording && loggedRecording.current === recording.entry.id) return;
    loggedRecording.current = recording?.entry.id ?? null;
    setStats((current) => ({ ...current, attempts: current.attempts + 1 }));
  }

  async function checkPilotWord(attempt: PilotAttempt) {
    const alreadyAccepted = phase === "accepted";
    if (!alreadyAccepted) setPhase("analyzing");
    const completed = await pilot.transcribe(attempt);
    if (!completed || alreadyAccepted) return;
    const { entry } = completed;
    const accepted = entry.tokens !== null && matchesPilotWord(entry.wordId, entry.tokens);
    const outcome = accepted ? "accepted" : "uncertain";
    logAttempt({
      lessonId, studentId, wordId: entry.wordId, word: entry.word, outcome, source: "microphone", accepted,
      score: null, analyzer: "wav2vec2-phoneme-pilot", durationMs: completed.durationMs,
      audioBytes: completed.audio.size,
    }, completed);
    if (accepted) setStats((current) => ({ ...current, acceptedWords: current.acceptedWords + 1 }));
    setPhase(outcome);
  }

  async function submitAudio(
    audio: Blob,
    durationMs: number,
    simulation?: SpeechOutcome,
  ) {
    if (!currentWord) return;

    const submittedWord = currentWord;
    setPhase("analyzing");
    setError(null);
    setLatestAnalysis(null);
    pilot.clear();

    try {
      let result: AnalyzeResponse;
      if (!simulation && isPilotWord(submittedWord.id)) {
        const analysis = await prototypeSpeechAnalyzer.analyze({
          expectedWord: submittedWord.word,
          targetPhoneme: submittedWord.targetPhoneme,
          audioBytes: audio.size,
          durationMs,
          mimeType: audio.type,
        });
        if (analysis.diagnostics.audioQuality === "ok") {
          const attempt = pilot.start(createAttemptId(), submittedWord, audio,
            new Date(recordingStartedAtRef.current).toISOString(), durationMs);
          await checkPilotWord(attempt);
          return;
        }
        result = {
          wordId: submittedWord.id,
          analysis,
          decision: evaluatePronunciation(analysis, submittedWord.rules),
        };
      } else {
        const formData = new FormData();
        formData.append("wordId", submittedWord.id);
        formData.append("audio", audio, "attempt.webm");
        formData.append("durationMs", String(durationMs));
        if (simulation) formData.append("simulation", simulation);

        const response = await fetch("/api/speech/analyze", { method: "POST", body: formData });
        if (!response.ok) throw new Error("analysis_failed");
        result = await response.json() as AnalyzeResponse;
      }
      logAttempt({
        lessonId,
        studentId,
        wordId: submittedWord.id,
        word: submittedWord.word,
        outcome: result.decision.status,
        source: result.analysis.diagnostics.source,
        accepted: result.decision.accepted,
        score: null,
        analyzer: result.analysis.analyzer,
        durationMs: result.analysis.diagnostics.durationMs,
        audioBytes: result.analysis.diagnostics.audioBytes,
        note: result.analysis.message,
      });
      setLatestAnalysis(result.analysis);

      if (result.decision.status === "accepted") {
        setStats((current) => ({
          ...current,
          acceptedWords: current.acceptedWords + 1,
        }));
      }
      setPhase(result.decision.status);
    } catch {
      setError("Не удалось проверить запись. Попробуйте ещё раз.");
      setPhase("ready");
    }
  }

  async function startRecording() {
    if (microphoneRequest.current || busy || (speechPilot && !pilot.enabled)) return;
    setError(null);
    setLatestAnalysis(null);
    pilot.clear();

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError(speechPilot
        ? "В этом браузере запись недоступна. Откройте занятие в браузере с поддержкой записи."
        : "В этом браузере запись недоступна. Используйте панель взрослого ниже.");
      setPhase("ready");
      return;
    }

    setPhase("requesting");
    const request = Symbol();
    microphoneRequest.current = request;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (microphoneRequest.current !== request) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        stopMeterRef.current?.();
        stopMeterRef.current = null;
        if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
        recordingTimeoutRef.current = null;
        const durationMs = Math.max(0, Date.now() - recordingStartedAtRef.current);
        const audio = new Blob(chunks, {
          type: recorder.mimeType || "audio/webm",
        });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        void submitAudio(audio, durationMs);
      };
      recorder.onerror = () => {
        stopMeterRef.current?.();
        stopMeterRef.current = null;
        recorder.onstop = null;
        if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
        recordingTimeoutRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setError("Запись прервалась. Проверьте микрофон и попробуйте ещё раз.");
        setPhase("audio_error");
      };

      recordingStartedAtRef.current = Date.now();
      recorder.start(250);
      stopMeterRef.current = watchForEndOfWord(stream, () => {
        if (recorder.state === "recording") recorder.stop();
      });
      setPhase("recording");
      recordingTimeoutRef.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, MAX_RECORDING_MS);
    } catch {
      if (microphoneRequest.current !== request) return;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      recorderRef.current = null;
      setError(speechPilot
        ? "Проверьте микрофон и разрешите браузеру доступ к нему."
        : "Разрешите доступ к микрофону или используйте панель взрослого ниже.");
      setPhase("ready");
    } finally {
      if (microphoneRequest.current === request) microphoneRequest.current = null;
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  function moveNext() {
    if (currentIndex >= words.length - 1) {
      setPhase("finished");
      return;
    }

    setCurrentIndex((index) => index + 1);
    setPhase("ready");
    setError(null);
    setLatestAnalysis(null);
  }

  function repeatAttempt() {
    pilot.clear();
    setPhase("ready");
    setError(null);
    setLatestAnalysis(null);
  }

  function skipWord() {
    if (!currentWord) return;

    pilot.clear();
    logAttempt({
      lessonId,
      studentId,
      wordId: currentWord.id,
      word: currentWord.word,
      outcome: "skipped",
      source: "adult",
      accepted: false,
      score: null,
      analyzer: "adult-control",
      durationMs: 0,
      audioBytes: 0,
      note: "Взрослый пропустил слово.",
      resolvedFrom: latestAnalysis?.outcome,
    });
    setStats((current) => ({
      ...current,
      skippedWords: current.skippedWords + 1,
    }));
    moveNext();
  }

  function acceptByAdult() {
    if (!currentWord || phase !== "uncertain") return;

    logAttempt({
      lessonId,
      studentId,
      wordId: currentWord.id,
      word: currentWord.word,
      outcome: "adult_accepted",
      source: "adult",
      accepted: true,
      score: null,
      analyzer: "adult-control",
      durationMs: pilot.attempt?.durationMs ?? latestAnalysis?.diagnostics.durationMs ?? 0,
      audioBytes: pilot.attempt?.audio.size ?? latestAnalysis?.diagnostics.audioBytes ?? 0,
      note: "Взрослый подтвердил результат вручную.",
      resolvedFrom: latestAnalysis?.outcome ?? "uncertain",
    }, pilot.attempt ?? undefined);
    setStats((current) => ({
      ...current,
      acceptedWords: current.acceptedWords + 1,
    }));
    setPhase("accepted");
  }

  function restart() {
    completionReportedRef.current = false;
    setSessionNumber((number) => number + 1);
    pilot.resetAccess();
    setCurrentIndex(0);
    setPhase("ready");
    setError(null);
    setLatestAnalysis(null);
    setStats({ acceptedWords: 0, skippedWords: 0, attempts: 0 });
  }

  async function simulate(outcome: SpeechOutcome) {
    await submitAudio(new Blob(["manual-prototype"], { type: "audio/webm" }), 1_000, outcome);
  }

  if (words.length === 0) {
    return (
      <div className={styles.emptyState}>
        <h2>В уроке пока нет слов</h2>
        <p>Вернитесь в конструктор и добавьте хотя бы одно слово.</p>
      </div>
    );
  }

  const instruction =
    mode === "read" ? "Прочитай слово вслух" : "Повтори слово за взрослым";
  const resultMessage = latestAnalysis?.message ?? error;
  const simulationControls = !speechPilot && !completed && phase !== "accepted" && (
    <details className={styles.prototypeControls}>
      <summary>Панель взрослого: смоделировать результат</summary>
      <p>Эти кнопки нужны для проверки всех состояний интерфейса.</p>
      <div className={styles.prototypeActions}>
        <button type="button" onClick={() => simulate("accepted")} disabled={busy}>Принято</button>
        <button type="button" onClick={() => simulate("retry")} disabled={busy}>Повторить</button>
        <button type="button" onClick={() => simulate("uncertain")} disabled={busy}>Не уверен</button>
        <button type="button" onClick={() => simulate("audio_error")} disabled={busy}>Ошибка записи</button>
      </div>
    </details>
  );

  return (
    <section className={styles.shell} aria-label={lessonTitle ?? "Логопедический урок"}>
      <div className={styles.meta}>
        <div>
          <p className={styles.kicker}>Занятие · {childName}</p>
          <h1 className={styles.title}>{lessonTitle ?? `Тренируем звук «${targetSound}»`}</h1>
          <p className={styles.lessonSettings}>
            {mode === "read" ? "Чтение" : "Повторение"} · {automaticWord
              ? "проверяем слово и звук «р»"
              : evaluationMode === "full_word" ? "оцениваем всё слово" : "оцениваем целевой звук"}
          </p>
        </div>
        <span className={styles.progressText}>
          {completed ? words.length : currentIndex + 1} / {words.length}
        </span>
      </div>

      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        aria-label={`Пройдено ${Math.round(progress)}%`}
      >
        <div className={styles.progressValue} style={{ width: `${progress}%` }} />
      </div>

      {(!completed || pilot.attempt) && words.some((word) => isPilotWord(word.id)) && (
        <AdultPilotGate
          key={sessionNumber}
          allowSetup={!pilot.attempt}
          openLabel="Включить показ для взрослого"
          onUnlock={pilot.unlock}
          onCredentialChange={resetCredential}
        >
          {!pilot.attempt && pilot.prewarm && <p role="status">{readiness}</p>}
          {pilot.attempt ? (
            <PilotComparison
              key={pilot.attempt.entry.id}
              attempt={pilot.attempt}
              showOutput={phase === "uncertain"}
              onRate={pilot.rate}
              onRetrySave={pilot.retrySave}
              onRetryTranscription={phase === "uncertain" ? () => { if (pilot.attempt) void checkPilotWord(pilot.attempt); } : undefined}
            />
          ) : !isPilotWord(currentWord.id) && <p>Распознавание доступно для слов «рыба», «корова» и «топор».</p>}
          {automaticWord && phase === "uncertain" && (
            <button type="button" onClick={acceptByAdult}>Подтвердить и открыть картинку</button>
          )}
          {automaticWord && simulationControls}
        </AdultPilotGate>
      )}

      <div className={styles.card} aria-live="polite">
        {completed ? (
          <div className={styles.completion} ref={promptRef}>
            <span className={styles.completionMark} aria-hidden="true">✓</span>
            <p className={styles.kicker}>Урок завершён</p>
            <h2>Готово, {childName}!</h2>
            <p>
              Пройдено слов: {words.length}. Принято: {stats.acceptedWords}, пропущено: {stats.skippedWords}.
            </p>
            <button className={styles.primaryButton} type="button" onClick={restart}>
              Пройти ещё раз
            </button>
          </div>
        ) : (
          <>
            <div className={styles.promptPanel} ref={promptRef}>
              <p className={styles.promptLabel}>{instruction}</p>
              <h2 className={styles.targetWord}>{currentWord.word}</h2>
              <p className={styles.targetHint}>
                {phase === "retry"
                  ? "Спокойно попробуй ещё раз."
                  : phase === "audio_error"
                    ? "Запишем слово ещё раз — это не ошибка произношения."
                    : currentWord.prompt}
              </p>

              {phase !== "accepted" && (
                <>
                  <button
                    className={`${styles.recordButton} ${phase === "recording" ? styles.recording : ""}`}
                    type="button"
                    aria-label={phase === "recording" ? "Остановить запись" : "Начать запись"}
                    onClick={phase === "recording" ? stopRecording : startRecording}
                    disabled={phase === "analyzing" || phase === "requesting" || (speechPilot && !pilot.enabled && phase !== "recording")}
                  >
                    <span aria-hidden="true">{phase === "recording" ? "■" : "●"}</span>
                  </button>
                  <span className={styles.recordCaption}>
                    {phase === "requesting"
                      ? "Ожидаем доступ к микрофону…"
                      : phase === "recording"
                        ? "Скажи слово и сделай паузу"
                        : phase === "analyzing"
                          ? automaticWord ? "Слушаем запись…" : "Проверяем качество записи…"
                          : speechPilot && !pilot.enabled ? "Сначала включите показ для взрослого" : "Нажми и скажи слово"}
                  </span>
                </>
              )}

              {resultMessage && (
                <p
                  className={`${styles.resultMessage} ${error ? styles.errorMessage : ""}`}
                  role={error ? "alert" : "status"}
                >
                  {resultMessage}
                </p>
              )}
            </div>

            <div ref={resultPanelRef} className={`${styles.resultPanel} ${styles[`state_${phase}`] ?? ""}`}>
              {phase === "accepted" ? (
                <>
                  <RewardPicture wordId={currentWord.id} label={currentWord.word} fallback={currentWord.rewardSymbol} />
                  <h3>Слово принято</h3>
                </>
              ) : phase === "uncertain" ? (
                <>
                  <span className={styles.stateMark} aria-hidden="true">?</span>
                  <h3>{pilot.attempt?.transcription === "error" ? "Не удалось проверить запись"
                    : pilot.attempt ? "Попробуем ещё раз" : "Нужно решение взрослого"}</h3>
                  <p>{pilot.attempt?.transcription === "error" ? "Попроси взрослого помочь с проверкой."
                    : pilot.attempt ? "Произнеси слово ещё раз, когда будешь готов."
                    : "Подтвердите попытку, чтобы открыть картинку, или повторите слово."}</p>
                  <div className={styles.resultActions}>
                    {!automaticWord && <button className={styles.primaryButton} type="button" onClick={acceptByAdult}>
                      Подтвердить
                    </button>}
                    <button className={styles.quietButton} type="button" onClick={pilot.attempt ? startRecording : repeatAttempt}>
                      Повторить
                    </button>
                  </div>
                </>
              ) : phase === "retry" ? (
                <>
                  <span className={styles.stateMark} aria-hidden="true">↻</span>
                  <h3>Попробуем ещё раз</h3>
                  <p>Это тестовый результат из панели взрослого.</p>
                  <button className={styles.quietButton} type="button" onClick={repeatAttempt}>
                    Новая попытка
                  </button>
                </>
              ) : phase === "audio_error" ? (
                <>
                  <span className={styles.stateMark} aria-hidden="true">!</span>
                  <h3>Запись не получилась</h3>
                  <p>Это техническая проблема, а не оценка речи ребёнка.</p>
                  <button className={styles.quietButton} type="button" onClick={repeatAttempt}>
                    Записать снова
                  </button>
                </>
              ) : (
                <>
                  <div className={styles.rewardPlaceholder} aria-hidden="true">{currentIndex + 1}</div>
                  <h3>{phase === "analyzing" ? "Проверяем запись" : "Какая картинка спряталась?"}</h3>
                  <p>{phase === "analyzing" && pilot.attempt ? pilot.attempt.message
                    : automaticWord ? "Скажи слово целиком, чтобы открыть картинку." : "Картинку открывает взрослый."}</p>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {!completed && (
        <>
          {!speechPilot && <div className={styles.prototypeNotice}>
            <span className={styles.noticeMark} aria-hidden="true">i</span>
            <div>
              <strong>Как проверяется запись</strong>
              <p>
                {automaticWord
                  ? "Игра распознаёт слово на этом устройстве. При первом запуске загрузится около 250 МБ. Чтобы сохранять транскрипции в журнале, введите код взрослого в начале урока."
                  : "Игра проверяет длительность и объём аудио. Решение о произношении принимает взрослый."}
              </p>
            </div>
          </div>}

          {!automaticWord && simulationControls}

          {!busy && phase !== "accepted" && (
            <button className={styles.skipButton} type="button" onClick={skipWord}>
              Пропустить это слово
            </button>
          )}
        </>
      )}
    </section>
  );
}
