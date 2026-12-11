"use client";

import { useEffect, useRef, useState } from "react";

import type { EvaluationMode, WordExercise } from "@/src/modules/content/types";
import { watchForEndOfWord } from "@/src/modules/exercise/end-of-word";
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
import { ModelReadiness } from "./ModelReadiness";
import { PilotComparison } from "./PilotComparison";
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

type PilotRecording = {
  id: string;
  wordId: string;
  recordedAt: string;
  audio: Blob;
};

const MAX_RECORDING_MS = 8_000;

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
  const [phase, setPhase] = useState<Phase>("ready");
  const [error, setError] = useState<string | null>(null);
  const [latestAnalysis, setLatestAnalysis] = useState<SpeechAnalysis | null>(null);
  const [pilotRecording, setPilotRecording] = useState<PilotRecording | null>(null);
  const [adultOpen, setAdultOpen] = useState(false);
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
  const pendingJournalWriteRef = useRef(Promise.resolve());
  const recordingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completionReportedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  const currentWord = words[currentIndex];
  const completed = phase === "finished";
  const busy = phase === "requesting" || phase === "recording" || phase === "analyzing";
  const completedWords = completed
    ? words.length
    : phase === "accepted"
      ? currentIndex + 1
      : currentIndex;
  const progress = (completedWords / Math.max(words.length, 1)) * 100;

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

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

  function logAttempt(attempt: Omit<SessionAttempt, "id" | "createdAt">) {
    appendSessionAttempt({
      ...attempt,
      id: createAttemptId(),
      createdAt: new Date().toISOString(),
    });
    setStats((current) => ({ ...current, attempts: current.attempts + 1 }));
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
    setPilotRecording(null);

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
        result = {
          wordId: submittedWord.id,
          analysis,
          decision: evaluatePronunciation(analysis, submittedWord.rules),
        };
        if (analysis.diagnostics.audioQuality === "ok") {
          setPilotRecording({
            id: createAttemptId(),
            wordId: submittedWord.id,
            recordedAt: new Date(recordingStartedAtRef.current).toISOString(),
            audio,
          });
        }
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
    if (microphoneRequest.current || busy || (speechPilot && !adultOpen)) return;
    setError(null);
    setLatestAnalysis(null);
    setPilotRecording(null);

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
      if (isPilotWord(currentWord.id)) {
        stopMeterRef.current = watchForEndOfWord(stream, () => {
          if (recorder.state === "recording") recorder.stop();
        });
      }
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
    setPilotRecording(null);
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
    setPilotRecording(null);
    setPhase("ready");
    setError(null);
    setLatestAnalysis(null);
  }

  function skipWord() {
    if (!currentWord) return;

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
    if (!currentWord) return;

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
      durationMs: latestAnalysis?.diagnostics.durationMs ?? 0,
      audioBytes: latestAnalysis?.diagnostics.audioBytes ?? 0,
      note: "Взрослый подтвердил результат вручную.",
      resolvedFrom: latestAnalysis?.outcome ?? "uncertain",
    });
    setStats((current) => ({
      ...current,
      acceptedWords: current.acceptedWords + 1,
    }));
    setPhase("accepted");
    setPilotRecording(null);
  }

  function restart() {
    completionReportedRef.current = false;
    setAdultOpen(false);
    setPilotRecording(null);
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

  return (
    <section className={styles.shell} aria-label={lessonTitle ?? "Логопедический урок"}>
      <div className={styles.meta}>
        <div>
          <p className={styles.kicker}>Занятие · {childName}</p>
          <h1 className={styles.title}>{lessonTitle ?? `Тренируем звук «${targetSound}»`}</h1>
          <p className={styles.lessonSettings}>
            {mode === "read" ? "Чтение" : "Повторение"} · оценка: {evaluationMode === "full_word" ? "всё слово" : "целевой звук"}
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

      {!completed && words.some((word) => isPilotWord(word.id)) && (
        <AdultPilotGate
          allowSetup={!pilotRecording}
          openLabel="Включить показ для взрослого"
          onOpenChange={setAdultOpen}
        >
          <ModelReadiness recordingPresent={!!pilotRecording} />
          {pilotRecording && pilotRecording.wordId === currentWord.id ? (
            <PilotComparison
              key={pilotRecording.id}
              audio={pilotRecording.audio}
              recordingId={pilotRecording.id}
              recordedAt={pilotRecording.recordedAt}
              pendingWriteRef={pendingJournalWriteRef}
              studentId={studentId}
              lessonId={lessonId}
              word={currentWord}
            />
          ) : !isPilotWord(currentWord.id) && <p>Распознавание доступно для слов «рыба», «корова» и «топор».</p>}
        </AdultPilotGate>
      )}

      <div className={styles.card} aria-live="polite">
        {completed ? (
          <div className={styles.completion}>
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
            <div className={styles.promptPanel}>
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
                    disabled={phase === "analyzing" || phase === "requesting" || (speechPilot && !adultOpen && phase !== "recording")}
                  >
                    <span aria-hidden="true">{phase === "recording" ? "■" : "●"}</span>
                  </button>
                  <span className={styles.recordCaption}>
                    {phase === "requesting"
                      ? "Ожидаем доступ к микрофону…"
                      : phase === "recording"
                        ? isPilotWord(currentWord.id) ? "Скажи слово и сделай паузу" : "Говори и нажми, когда закончишь"
                        : phase === "analyzing"
                          ? "Проверяем качество записи…"
                          : speechPilot && !adultOpen ? "Сначала включите показ для взрослого" : "Нажми и скажи слово"}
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

            <div className={`${styles.resultPanel} ${styles[`state_${phase}`] ?? ""}`}>
              {phase === "accepted" ? (
                <>
                  <div className={styles.rewardSymbol} role="img" aria-label={currentWord.word}>
                    {currentWord.rewardSymbol}
                  </div>
                  <h3>Слово принято</h3>
                  <button className={styles.secondaryButton} type="button" onClick={moveNext}>
                    {currentIndex === words.length - 1 ? "Завершить урок" : "Следующее слово"}
                  </button>
                </>
              ) : phase === "uncertain" ? (
                <>
                  <span className={styles.stateMark} aria-hidden="true">?</span>
                  <h3>Нужно решение взрослого</h3>
                  <p>Подтвердите попытку, чтобы открыть картинку, или повторите слово.</p>
                  <div className={styles.resultActions}>
                    <button className={styles.primaryButton} type="button" onClick={acceptByAdult}>
                      Подтвердить
                    </button>
                    <button className={styles.quietButton} type="button" onClick={repeatAttempt}>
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
                  <h3>{phase === "analyzing" ? "Проверяем запись" : "Картинка откроется после решения"}</h3>
                  <p>Произношение в этой версии подтверждает взрослый.</p>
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
                Игра проверяет длительность и объём аудио. Решение о произношении принимает взрослый.
              </p>
            </div>
          </div>}

          {!speechPilot && phase !== "accepted" && (
            <details className={styles.prototypeControls}>
              <summary>Панель взрослого: смоделировать результат</summary>
              <p>Эти кнопки нужны для проверки всех состояний интерфейса.</p>
              <div className={styles.prototypeActions}>
                <button type="button" onClick={() => simulate("accepted")} disabled={busy}>
                  Принято
                </button>
                <button type="button" onClick={() => simulate("retry")} disabled={busy}>
                  Повторить
                </button>
                <button type="button" onClick={() => simulate("uncertain")} disabled={busy}>
                  Не уверен
                </button>
                <button type="button" onClick={() => simulate("audio_error")} disabled={busy}>
                  Ошибка записи
                </button>
              </div>
            </details>
          )}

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
