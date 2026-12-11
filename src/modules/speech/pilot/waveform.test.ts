import { describe, expect, it } from "vitest";

import { prepareWaveform } from "./waveform";

describe("pilot waveform preprocessing", () => {
  it("discards empty, too short, silent and constant recordings", () => {
    expect(prepareWaveform([])).toBeNull();
    expect(prepareWaveform([new Float32Array(399)])).toBeNull();
    expect(prepareWaveform([new Float32Array(400)])).toBeNull();
    expect(prepareWaveform([new Float32Array(400).fill(0.5)])).toBeNull();
  });

  it("mixes channels before wav2vec normalization", () => {
    const left = Float32Array.from({ length: 800 }, (_, i) => i % 2 ? 0.6 : 0.2);
    const right = new Float32Array(800).fill(0.2);
    const mono = prepareWaveform([left, right]);
    const scale = 1 / Math.sqrt(0.01 + 1e-7);
    expect(mono?.[0]).toBeCloseTo(-0.1 * scale, 6);
    expect(mono?.[1]).toBeCloseTo(0.1 * scale, 6);
    expect(prepareWaveform([left, left.map((sample) => -sample)])).toBeNull();
  });
});
