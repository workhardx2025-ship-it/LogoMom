import * as ort from "./runtime/ort.wasm.min.mjs";
import { decodePhonemes } from "./ctc.mjs";

// ONNX export and accompanying vocab.json from qnighy, base weights from Meta (Apache-2.0).
const revision = "d2987af7ae07d53eafee15dc7190479062faa1e8";
const modelURL = `https://huggingface.co/qnighy/wav2vec2-xlsr-53-espeak-cv-ft-ONNX/resolve/${revision}/onnx/model_q4.onnx`;
const modelSize = 241430967;
const modelDigest = "d6268189f919b7eeecff55512d433fc704c12247537318d906a07698ff77cf70";

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = new URL("./runtime/", import.meta.url).href;
ort.env.logLevel = "error";
let session;
let vocabulary;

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

async function loadSession() {
  const vocabResponse = await fetch(new URL("./vocab.json", import.meta.url));
  if (!vocabResponse.ok) throw new Error("Не удалось загрузить словарь фонем. Повторите попытку.");
  const mapping = await vocabResponse.json();
  vocabulary = [];
  for (const [token, id] of Object.entries(mapping)) vocabulary[id] = token;
  const bytes = await loadModelBytes();
  status("Запускаем модель на этом устройстве…");
  try {
    session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  } catch {
    throw new Error("Браузер не смог открыть модель. Попробуйте освободить память или открыть пилот на компьютере.");
  }
}

self.onmessage = async ({ data: pcm }) => {
  try {
    if (!session) await loadSession();
    if (pcm === null) {
      self.postMessage({ type: "ready" });
      return;
    }
    status("Распознаём последовательность фонем…");
    const shape = [1, pcm.length];
    // The pinned graph exposes a single float32 input for the unpadded recording.
    const { logits } = await session.run({ input_values: new ort.Tensor("float32", pcm, shape) });
    self.postMessage({ type: "result", tokens: decodePhonemes(logits, vocabulary) });
  } catch (error) {
    const message = error instanceof Error && /[А-Яа-яЁё]/.test(error.message)
      ? error.message
      : "Локальное распознавание не удалось. Попробуйте ещё раз или откройте пилот на компьютере.";
    self.postMessage({ type: "error", message });
  }
};
