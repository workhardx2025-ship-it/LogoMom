import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ gpu: vi.fn(), multi: vi.fn(), single: vi.fn(), device: null }));
vi.mock("../../../../public/phoneme-pilot/runtime-loader.mjs", () => ({
  loadRuntime: (backend, threads) => ({
    env: { wasm: { numThreads: threads }, webgpu: { get device() { return mocks.device; } } },
    InferenceSession: { create: backend === "webgpu" ? mocks.gpu : threads > 1 ? mocks.multi : mocks.single },
    Tensor: class {
      constructor(_type, data) { this.data = data; }
    },
  }),
}));

function session() {
  const logits = { dims: [1, 1, 5], data: [0, 0, 0, 0, 1], dispose: vi.fn() };
  return { run: vi.fn().mockResolvedValue({ logits }), release: vi.fn().mockResolvedValue() };
}

async function worker({ software = false, isolated = true } = {}) {
  vi.resetModules();
  const replies = [];
  // The fake runtime only needs the expected file size, not actual weights.
  const cacheMatch = vi.fn(async () => ({ arrayBuffer: async () => ({ byteLength: 241430967 }) }));
  const scope = {
    location: { href: "https://example.test/worker.mjs" }, crossOriginIsolated: isolated,
    postMessage: (message) => replies.push(message),
    caches: { open: async () => ({ match: cacheMatch }) },
  };
  const device = Object.assign(new EventTarget(), { lost: new Promise(() => {}), destroy: vi.fn() });
  mocks.device = device;
  const adapter = {
    info: { isFallbackAdapter: software }, features: new Set(), limits: {}, requestDevice: async () => device,
  };
  vi.stubGlobal("navigator", { hardwareConcurrency: 8, gpu: { requestAdapter: async () => adapter } });
  vi.stubGlobal("Worker", class {});
  vi.stubGlobal("self", scope);
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ r: 4 }) }));
  await import("../../../../public/phoneme-pilot/worker.mjs");
  return {
    cacheMatch, device, replies,
    async send(pcm) {
      await scope.onmessage({ data: pcm });
      return replies.at(-1);
    },
  };
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("replays the original audio on a fresh single-thread runtime after GPU run and CPU pool failures", async () => {
  const gpu = session();
  gpu.run.mockRejectedValue(new Error("GPU pipeline failed"));
  const single = session();
  mocks.gpu.mockResolvedValue(gpu);
  mocks.multi.mockRejectedValue(new Error("thread initialization failed"));
  mocks.single.mockResolvedValue(single);
  const { send, device, replies, cacheMatch } = await worker();
  expect(await send(null)).toMatchObject({ type: "ready", metrics: { backend: "webgpu" } });
  const pcm = Float32Array.of(0.5);
  expect(await send(pcm)).toMatchObject({ type: "result", tokens: ["r"], metrics: { backend: "wasm", threads: 1 } });
  expect(single.run.mock.calls[0][0].input_values.data).toBe(pcm);
  expect(gpu.release).toHaveBeenCalledOnce();
  expect(device.destroy).toHaveBeenCalledOnce();
  expect(cacheMatch).toHaveBeenCalledOnce();
  await send(pcm);
  expect(mocks.gpu).toHaveBeenCalledOnce();
  expect(mocks.multi).toHaveBeenCalledOnce();
  expect(mocks.single).toHaveBeenCalledOnce();
  expect(replies.filter(({ type }) => type === "result")).toHaveLength(2);
});

it("discards a GPU result produced during a device error and returns the threaded CPU result", async () => {
  const gpu = session();
  const cpu = session();
  mocks.gpu.mockResolvedValue(gpu);
  mocks.multi.mockResolvedValue(cpu);
  const { send, device } = await worker();
  const invalidLogits = { dispose: vi.fn() };
  gpu.run.mockImplementation(async () => {
    device.dispatchEvent(new Event("uncapturederror"));
    return { logits: invalidLogits };
  });
  expect(await send(Float32Array.of(0.1))).toMatchObject({
    type: "result", tokens: ["r"], metrics: { backend: "wasm", threads: 4 },
  });
  expect(invalidLogits.dispose).toHaveBeenCalledOnce();
  expect(mocks.single).not.toHaveBeenCalled();
});

it("uses the compatibility backend without attempting a software GPU or a non-isolated thread pool", async () => {
  mocks.single.mockResolvedValue(session());
  const { send } = await worker({ software: true, isolated: false });
  expect(await send(null)).toMatchObject({ type: "ready", metrics: { backend: "wasm", threads: 1 } });
  expect(mocks.gpu).not.toHaveBeenCalled();
  expect(mocks.multi).not.toHaveBeenCalled();
});
