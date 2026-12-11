import { prepareWaveform, SAMPLE_RATE } from "./waveform";

export type PilotRuntime = { backend: "webgpu" | "wasm"; threads: number; setupMs: number };
export type PilotRunMetrics = PilotRuntime & { inferenceMs: number };
type WorkerOutput = { tokens: string[]; metrics?: PilotRuntime | PilotRunMetrics };

type WorkerReply =
  | { type: "status"; message: string }
  | { type: "ready"; metrics?: PilotRuntime }
  | { type: "result"; tokens: string[]; metrics?: PilotRunMetrics }
  | { type: "error"; message: string };

let worker: Worker | null = null;
let busy = false;
let warming: Promise<WorkerOutput> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function releaseWorker() {
  worker?.terminate();
  worker = null;
  clearTimeout(idleTimer);
}

async function decodeRecording(audio: Blob) {
  if (!audio.size) return null;
  if (audio.size > 10 * 1024 * 1024) throw new Error("Запись слишком большая. Запишите одно слово.");
  if (typeof OfflineAudioContext === "undefined") {
    throw new Error("Этот браузер не поддерживает подготовку записи для модели.");
  }
  // decodeAudioData resamples every channel to the context rate before mixing.
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await audio.arrayBuffer());
  } catch {
    throw new Error("Не удалось прочитать аудиозапись. Запишите слово ещё раз.");
  }
  if (decoded.duration > 12) throw new Error("Запись слишком длинная. Запишите одно слово.");
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
  return prepareWaveform(channels);
}

async function runWorker(
  audio: Blob | null,
  onStatus: (message: string) => void,
  signal: AbortSignal,
): Promise<WorkerOutput> {
  if (signal.aborted) throw new DOMException("Проверка отменена.", "AbortError");
  if (busy) throw new Error("Дождитесь окончания предыдущей проверки.");
  busy = true;
  clearTimeout(idleTimer);

  return new Promise<WorkerOutput>((resolve, reject) => {
    let finished = false;
    let watchdog: ReturnType<typeof setTimeout>;
    function finish() {
      finished = true;
      busy = false;
      clearTimeout(watchdog);
      signal.removeEventListener("abort", cancel);
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
      }
    }
    function fail(error: unknown) {
      if (finished) return;
      finish();
      releaseWorker();
      reject(error);
    }
    function succeed(tokens: string[], metrics?: PilotRuntime | PilotRunMetrics) {
      finish();
      // Reuse the loaded session for subsequent words, then give its memory back.
      if (worker) idleTimer = setTimeout(releaseWorker, 120_000);
      resolve({ tokens, metrics });
    }
    function cancel() {
      fail(new DOMException("Проверка отменена.", "AbortError"));
    }
    function status(message: string) {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => fail(new Error("Браузер не дождался ответа модели. Попробуйте ещё раз.")), 180_000);
      onStatus(message);
    }

    signal.addEventListener("abort", cancel, { once: true });
    const run = async () => {
      status(audio ? "Подготавливаем аудиозапись…" : "Подготавливаем модель…");
      const pcm = audio ? await decodeRecording(audio) : null;
      if (finished) return;
      if (audio && !pcm) return succeed([]);
      if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") {
        throw new Error("Для локального распознавания нужен браузер с поддержкой WebAssembly и Web Worker.");
      }
      worker ??= new Worker("/phoneme-pilot/worker.mjs", { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if (data.type === "status") status(data.message);
        else if (data.type === "ready") succeed([], data.metrics);
        else if (data.type === "result") succeed(data.tokens, data.metrics);
        else fail(new Error(data.message));
      };
      worker.onerror = worker.onmessageerror = () => fail(new Error("Не удалось запустить локальное распознавание. Попробуйте ещё раз."));
      worker.postMessage(pcm, pcm ? [pcm.buffer] : []);
    };
    void run().catch(fail);
  });
}

export async function prepareModel(onStatus: (message: string) => void, signal: AbortSignal) {
  const task = runWorker(null, onStatus, signal);
  warming = task;
  try {
    return (await task).metrics;
  } finally {
    if (warming === task) warming = null;
  }
}

export async function transcribeRecording(
  audio: Blob, onStatus: (message: string) => void, signal: AbortSignal,
): Promise<{ tokens: string[]; metrics?: PilotRunMetrics }> {
  if (warming) {
    onStatus("Ожидаем готовности модели…");
    // Closing the adult panel may cancel its preload while this recording is waiting.
    // An active recording can initialize its own session after a failed preload.
    await warming.catch(() => {});
  }
  const { tokens, metrics } = await runWorker(audio, onStatus, signal);
  return { tokens, metrics: metrics && "inferenceMs" in metrics ? metrics : undefined };
}
