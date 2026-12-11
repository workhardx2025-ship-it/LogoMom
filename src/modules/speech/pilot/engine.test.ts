import { afterEach, expect, it, vi } from "vitest";

class TestWorker {
  static instances: TestWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  terminate = vi.fn();
  postMessage = vi.fn();
  constructor() {
    TestWorker.instances.push(this);
  }
}

async function setup(samples = Float32Array.from({ length: 800 }, (_, i) => i % 2 - 0.5)) {
  vi.resetModules();
  TestWorker.instances = [];
  vi.stubGlobal("Worker", TestWorker);
  vi.stubGlobal("OfflineAudioContext", class {
    async decodeAudioData() {
      return { duration: samples.length / 16000, numberOfChannels: 1, getChannelData: () => samples };
    }
  });
  return (await import("./engine")).transcribeRecording;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("returns an empty result without starting a worker for silence", async () => {
  const transcribe = await setup(new Float32Array(800));
  await expect(transcribe(new Blob(["silent"]), vi.fn(), new AbortController().signal)).resolves.toEqual({ tokens: [] });
  expect(TestWorker.instances).toHaveLength(0);
});

it("uses the preloaded session when speech finishes during model preparation", async () => {
  const transcribe = await setup();
  const { prepareModel } = await import("./engine");
  const signal = new AbortController().signal;
  const ready = prepareModel(vi.fn(), signal);
  const done = transcribe(new Blob(["sample"]), vi.fn(), signal);
  const worker = TestWorker.instances[0];
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
  const gpu = { backend: "webgpu", threads: 1, setupMs: 200 };
  worker.onmessage?.({ data: { type: "ready", metrics: gpu } });
  await expect(ready).resolves.toEqual(gpu);
  await vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalledTimes(2));
  const actual = { backend: "wasm", threads: 4, setupMs: 325, inferenceMs: 180 };
  worker.onmessage?.({ data: { type: "result", tokens: ["r"], metrics: actual } });
  await expect(done).resolves.toEqual({ tokens: ["r"], metrics: actual });
  expect(TestWorker.instances).toHaveLength(1);
});

it("stops a running worker when cancelled and can start a fresh attempt", async () => {
  const transcribe = await setup();
  const audio = new Blob(["sample"]);
  const controller = new AbortController();
  const first = transcribe(audio, vi.fn(), controller.signal);
  await vi.waitFor(() => expect(TestWorker.instances).toHaveLength(1));
  controller.abort();
  await expect(first).rejects.toMatchObject({ name: "AbortError" });
  expect(TestWorker.instances[0].terminate).toHaveBeenCalledOnce();

  const second = transcribe(audio, vi.fn(), new AbortController().signal);
  await vi.waitFor(() => expect(TestWorker.instances).toHaveLength(2));
  TestWorker.instances[1].onmessage?.({ data: { type: "result", tokens: ["r"] } });
  await expect(second).resolves.toEqual({ tokens: ["r"] });
});

it("continues a recording when the adult closes the panel during preload", async () => {
  const transcribe = await setup();
  const { prepareModel } = await import("./engine");
  const preloadController = new AbortController();
  const preload = prepareModel(vi.fn(), preloadController.signal);
  const cancelled = expect(preload).rejects.toMatchObject({ name: "AbortError" });
  const result = transcribe(new Blob(["sample"]), vi.fn(), new AbortController().signal);
  preloadController.abort();
  await cancelled;
  await vi.waitFor(() => expect(TestWorker.instances).toHaveLength(2));
  TestWorker.instances[1].onmessage?.({ data: { type: "result", tokens: ["r"] } });
  await expect(result).resolves.toEqual({ tokens: ["r"] });
});

it("resets the timeout on download progress and terminates an unresponsive worker", async () => {
  const transcribe = await setup();
  vi.useFakeTimers();
  const run = transcribe(new Blob(["sample"]), vi.fn(), new AbortController().signal);
  const error = expect(run).rejects.toThrow("не дождался");
  await vi.advanceTimersByTimeAsync(170_000);
  const worker = TestWorker.instances[0];
  worker.onmessage?.({ data: { type: "status", message: "Загрузка…" } });
  await vi.advanceTimersByTimeAsync(170_000);
  expect(worker.terminate).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(10_000);
  await error;
  expect(worker.terminate).toHaveBeenCalledOnce();
});
