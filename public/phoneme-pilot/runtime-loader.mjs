export async function loadRuntime(backend, threads) {
  // ORT initializes its WASM pool once per JS module and remembers initialization
  // failures. A distinct CPU module instance makes a one-thread retry independent.
  const entry = backend === "webgpu" ? "./runtime/ort.webgpu.min.mjs" : `./runtime/ort.wasm.min.mjs?threads=${threads}`;
  const ort = await import(entry);
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = new URL("./runtime/", import.meta.url).href;
  ort.env.logLevel = "error";
  return ort;
}
