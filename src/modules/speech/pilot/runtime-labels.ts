import type { PilotRuntime } from "./engine";

const seconds = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const plurals = new Intl.PluralRules("ru-RU");

export function secondsLabel(milliseconds: number): string {
  return `${seconds.format(milliseconds / 1000)} с`;
}

export function runtimeLabel({ backend, threads }: PilotRuntime): string {
  if (backend === "webgpu") return "Видеокарта (WebGPU)";
  const form = plurals.select(threads);
  const unit = form === "one" ? "поток" : form === "few" ? "потока" : "потоков";
  return `Процессор (${threads} ${unit})`;
}
