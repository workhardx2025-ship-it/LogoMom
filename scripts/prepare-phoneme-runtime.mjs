import { copyFile, mkdir } from "node:fs/promises";

// Keep executable code on the app's origin. Only the model weights live on Hugging Face.
// The webgpu entry in the pinned ORT release loads its Asyncify WASM build.
const files = [
  "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
  "ort.webgpu.min.mjs",
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
];
const source = new URL("../node_modules/onnxruntime-web/dist/", import.meta.url);
const target = new URL("../public/phoneme-pilot/runtime/", import.meta.url);
await mkdir(target, { recursive: true });
await Promise.all(files.map((file) => copyFile(new URL(file, source), new URL(file, target))));
