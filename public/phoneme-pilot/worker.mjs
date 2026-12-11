import { decodePhonemes } from "./ctc.mjs";
import { loadRuntime } from "./runtime-loader.mjs";

// ONNX export and accompanying vocab.json from qnighy, base weights from Meta (Apache-2.0).
const revision = "d2987af7ae07d53eafee15dc7190479062faa1e8";
const modelURL = `https://huggingface.co/qnighy/wav2vec2-xlsr-53-espeak-cv-ft-ONNX/resolve/${revision}/onnx/model_q4.onnx`;
const modelSize = 241430967;
const modelDigest = "d6268189f919b7eeecff55512d433fc704c12247537318d906a07698ff77cf70";

let candidates;
let active;
let vocabulary;
let weights;
let setupMs = 0;

function status(message) {
  self.postMessage({ type: "status", message });
}

async function downloadModel() {
  let response;
  try {
    response = await fetch(modelURL, { credentials: "omit", referrerPolicy: "no-referrer" });
  } catch {
    throw new Error("Не удалось скачать модель с Hugging Face. Проверьте подключение и повторите попытку.");
  }
  if (!response.ok || !response.body) {
    throw new Error("Файл модели недоступен. Повторите попытку загрузки позже.");
  }
  const bytes = new Uint8Array(modelSize);
  let count = 0;
  let lastReport = 0;
  const reader = response.body.getReader();
  while (true) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch {
      throw new Error("Загрузка модели прервалась. Проверьте соединение и повторите попытку.");
    }
    if (chunk.done) break;
    if (count + chunk.value.length > modelSize) throw new Error("Получен неверный размер файла модели.");
    bytes.set(chunk.value, count);
    count += chunk.value.length;
    if (performance.now() - lastReport >= 700) {
      status(`Загружаем модель: ${Math.floor(count / 1e6)} из 241 МБ…`);
      lastReport = performance.now();
    }
  }
  if (count !== modelSize) throw new Error("Файл модели загрузился не полностью. Повторите попытку.");
  status("Проверяем загруженный файл…");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== modelDigest) throw new Error("Не удалось проверить файл модели. Повторите загрузку.");
  return bytes;
}

async function loadModelBytes() {
  let cache;
  try {
    cache = await self.caches.open("logomom-phoneme-q4-v1");
    const stored = await cache.match(modelURL);
    if (stored) {
      status("Читаем модель из кэша браузера…");
      const buffer = await stored.arrayBuffer();
      if (buffer.byteLength === modelSize) return new Uint8Array(buffer);
      await cache.delete(modelURL);
    }
  } catch {
    // Browser privacy settings can disable CacheStorage. Inference still works for the session.
  }
  status("Загружаем модель с Hugging Face, около 241 МБ…");
  const bytes = await downloadModel();
  if (cache) {
    status("Сохраняем модель в браузере…");
    try {
      await cache.put(modelURL, new Response(bytes));
    } catch {
      // Cache quota is optional. The verified bytes can be used immediately.
    }
  }
  return bytes;
}

async function loadVocabulary() {
  const vocabResponse = await fetch(new URL("./vocab.json", import.meta.url));
  if (!vocabResponse.ok) throw new Error("Не удалось загрузить словарь фонем. Повторите попытку.");
  const mapping = await vocabResponse.json();
  vocabulary = [];
  for (const [token, id] of Object.entries(mapping)) vocabulary[id] = token;
}

function softwareAdapter(info) {
  const description = [info?.vendor, info?.architecture, info?.description].join(" ");
  return info?.isFallbackAdapter || /swiftshader|llvmpipe|software|basic render driver/i.test(description);
}

async function selectCandidates() {
  const mode = new URL(self.location.href).searchParams.get("mode");
  const threads = self.crossOriginIsolated && typeof SharedArrayBuffer !== "undefined" && typeof Worker !== "undefined"
    ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const choices = [];
  if (mode !== "single" && mode !== "wasm" && navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (adapter) {
        const info = adapter.info ?? await adapter.requestAdapterInfo?.();
        if (!softwareAdapter(info) && !adapter.isFallbackAdapter) {
          choices.push({ backend: "webgpu", threads: 1, adapter });
        }
      }
    } catch {
      // Some browsers expose navigator.gpu while device access is disabled.
    }
  }
  if (mode !== "single" && threads > 1) choices.push({ backend: "wasm", threads });
  choices.push({ backend: "wasm", threads: 1 });
  return choices;
}

async function createSession({ backend, threads, adapter }) {
  const ort = await loadRuntime(backend, threads);
  if (adapter) ort.env.webgpu.adapter = adapter;
  // Only request the WebGPU EP here. ORT places unsupported operators on CPU by
  // default; adding "wasm" as a second EP could silently select CPU for the whole graph.
  const session = await ort.InferenceSession.create(weights, { executionProviders: [backend] });
  let device;
  const health = { failed: false };
  if (adapter) {
    try {
      // The native provider negotiates its own Dawn device features/limits. Check
      // that actual device as well as the adapter returned by the browser probe.
      device = await ort.env.webgpu.device;
      if (!device || softwareAdapter(device.adapterInfo)) throw new Error("Hardware WebGPU unavailable");
      const markFailed = () => { health.failed = true; };
      void device.lost.then(markFailed);
      device.addEventListener("uncapturederror", markFailed);
    } catch (error) {
      await session.release().catch(() => {});
      throw error;
    }
  }
  return { ort, device, health, session, backend, threads: ort.env.wasm.numThreads };
}

async function prepare() {
  const start = performance.now();
  candidates ??= await selectCandidates();
  if (!vocabulary) await loadVocabulary();
  weights ??= await loadModelBytes();
  while (candidates.length) {
    const choice = candidates.shift();
    status(choice.backend === "webgpu" ? "Запускаем модель на видеокарте…"
      : `Запускаем модель на процессоре (потоков: ${choice.threads})…`);
    try {
      active = await createSession(choice);
      setupMs += performance.now() - start;
      return;
    } catch {
      // A reported adapter or thread count alone does not guarantee this graph can run.
    }
  }
  throw new Error("Браузер не смог открыть модель. Попробуйте освободить память или открыть пилот на компьютере.");
}

function metrics() {
  return { backend: active.backend, threads: active.threads, setupMs: Math.round(setupMs) };
}

self.onmessage = async ({ data: pcm }) => {
  try {
    if (!active) await prepare();
    if (pcm === null) return self.postMessage({ type: "ready", metrics: metrics() });
    for (;;) {
      status("Распознаём последовательность фонем…");
      const start = performance.now();
      let output;
      try {
        if (active.health.failed) throw new Error("GPU device lost");
        const tensor = new active.ort.Tensor("float32", pcm, [1, pcm.length]);
        output = await active.session.run({ input_values: tensor });
        if (active.health.failed) throw new Error("GPU device lost");
      } catch (error) {
        output?.logits.dispose();
        if (!candidates.length) throw error;
        // Drivers can fail while compiling the first input shape or be lost later.
        // Retry this exact recording on the next backend.
        await active.session.release().catch(() => {});
        active.device?.destroy();
        active = undefined;
        status("Переключаем распознавание на процессор…");
        await prepare();
        continue;
      }
      const inferenceMs = Math.round(performance.now() - start);
      const tokens = decodePhonemes(output.logits, vocabulary);
      output.logits.dispose();
      weights = undefined;
      self.postMessage({ type: "result", tokens, metrics: { ...metrics(), inferenceMs } });
      return;
    }
  } catch (error) {
    const message = error instanceof Error && /[А-Яа-яЁё]/.test(error.message)
      ? error.message
      : "Локальное распознавание не удалось. Попробуйте ещё раз или откройте пилот на компьютере.";
    self.postMessage({ type: "error", message });
  }
};
