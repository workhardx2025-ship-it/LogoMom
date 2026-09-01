"use client";

import { useEffect, useRef, useState } from "react";

import type { EvaluationMode, WordExercise } from "@/src/modules/content/types";
import {
  appendSessionAttempt,
  type SessionAttempt,
} from "@/src/modules/exercise/session-log";
import type {
  SpeechAnalysis,
  SpeechOutcome,
} from "@/src/modules/speech/contracts";

import styles from "./ExercisePlayer.module.css";

type Phase =
  | "ready"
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
  studentId?: string;
  lessonTitle?: string;
  targetSound?: string;
  mode?: "repeat" | "read";
  evaluationMode?: EvaluationMode;
  onComplete?: (summary: ExerciseCompletion) => void;
};

type SessionStats = {
  acceptedWords: number;
  skippedWords: number;
  attempts: number;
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
  onComplete,
}: ExercisePlayerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("ready");
  const [error, setError] = useState<string | null>(null);
  const [latestAnalysis, setLatestAnalysis] = useState<SpeechAnalysis | null>(null);
  const [stats, setStats] = useState<SessionStats>({
    acceptedWords: 0,
    skippedWords: 0,
    attempts: 0,
  });
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const recordingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completionReportedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  const currentWord = words[currentIndex];
  const completed = phase === "finished";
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

    try {
      const formData = new FormData();
      formData.append("wordId", submittedWord.id);
      formData.append("audio", audio, "attempt.webm");
      formData.append("durationMs", String(durationMs));
      if (simulation) formData.append("simulation", simulation);

      const response = await fetch("/api/speech/analyze", { method: "POST", body: formData });
      if (!response.ok) throw new Error("analysis_failed");

      const result = (await response.json()) as AnalyzeResponse;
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
      setError("Не удалось проверить запись. Попробуйте ещё раз или используйте панель взрослого.");
      setPhase("ready");
    }
  }

  async function startRecording() {
    setError(null);
    setLatestAnalysis(null);

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("В этом браузере запись недоступна. Используйте панель взрослого ниже.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const recorder = new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (recordingTimeoutRef.current) clearTimeout(recordingTimeoutRef.current);
        recordingTimeoutRef.current = null;
        const durationMs = Math.max(0, Date.now() - recordingStartedAtRef.current);
        const audio = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        void submitAudio(audio, durationMs);
      };
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop());
        setError("Запись прервалась. Проверьте микрофон и попробуйте ещё раз.");
        setPhase("audio_error");
      };

      recordingStartedAtRef.current = Date.now();
      recorder.start(250);
      setPhase("recording");
      recordingTimeoutRef.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, MAX_RECORDING_MS);
    } catch {
      setError("Разрешите доступ к микрофону или используйте панель взрослого ниже.");
      setPhase("ready");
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
  }

  function restart() {
    completionReportedRef.current = false;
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

      <div className={styles.card} aria-live="polite">
        {completed ? (
          <div className={styles.completion}>
            <span className={styles.completionMark} aria-hidden="true">✓</span>
            <p className={styles.kicker}>Урок завершён</p>
            <h2>Готово, {childName}!</h2>
            <p>
              Пройдено слов: {words.length}. Принято: {stats.acceptedWords}, пропущено: {stats.skippedWords}.
            </p>
            <p className={styles.savedNote}>Результаты попыток сохранены только в этом браузере.</p>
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
                    disabled={phase === "analyzing"}
                  >
                    <span aria-hidden="true">{phase === "recording" ? "■" : "●"}</span>
                  </button>
                  <span className={styles.recordCaption}>
                    {phase === "recording"
                      ? "Говори и нажми, когда закончишь"
                      : phase === "analyzing"
                        ? "Проверяем качество записи…"
                        : "Нажми и скажи слово"}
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
                  <p>Результат отмечен в локальном журнале.</p>
                  <button className={styles.secondaryButton} type="button" onClick={moveNext}>
                    {currentIndex === words.length - 1 ? "Завершить урок" : "Следующее слово"}
                  </button>
                </>
              ) : phase === "uncertain" ? (
                <>
                  <span className={styles.stateMark} aria-hidden="true">?</span>
                  <h3>Нужно решение взрослого</h3>
                  <p>Аудио записано, но прототип пока не умеет проверять произношение.</p>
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
          <div className={styles.prototypeNotice}>
            <span className={styles.noticeMark} aria-hidden="true">i</span>
            <div>
              <strong>Тестовый анализ без речевой модели</strong>
              <p>
                Запись проверяется только на наличие, размер и длительность. Система не распознаёт слово и не оценивает звук «{targetSound}».
              </p>
            </div>
          </div>

          {phase !== "accepted" && (
            <details className={styles.prototypeControls}>
              <summary>Панель взрослого: смоделировать результат</summary>
              <p>Эти кнопки нужны для проверки всех состояний интерфейса.</p>
              <div className={styles.prototypeActions}>
                <button type="button" onClick={() => simulate("accepted")} disabled={phase === "recording" || phase === "analyzing"}>
                  Принято
                </button>
                <button type="button" onClick={() => simulate("retry")} disabled={phase === "recording" || phase === "analyzing"}>
                  Повторить
                </button>
                <button type="button" onClick={() => simulate("uncertain")} disabled={phase === "recording" || phase === "analyzing"}>
                  Не уверен
                </button>
                <button type="button" onClick={() => simulate("audio_error")} disabled={phase === "recording" || phase === "analyzing"}>
                  Ошибка записи
                </button>
              </div>
            </details>
          )}

          {phase !== "recording" && phase !== "analyzing" && phase !== "accepted" && (
            <button className={styles.skipButton} type="button" onClick={skipWord}>
              Пропустить это слово
            </button>
          )}
        </>
      )}
    </section>
  );
}
