export const SAMPLE_RATE = 16_000;

/** Match Wav2Vec2FeatureExtractor's unpadded zero-mean, unit-variance input. */
export function prepareWaveform(channels: Float32Array[]): Float32Array<ArrayBuffer> | null {
  const length = channels[0]?.length ?? 0;
  // The model's convolutional frontend needs at least 400 samples for one frame.
  if (length < 400) return null;
  const mono = new Float32Array(length);
  let sum = 0;
  for (let i = 0; i < length; i++) {
    let value = 0;
    for (const channel of channels) value += channel[i];
    mono[i] = value / channels.length;
    sum += mono[i];
  }
  const mean = sum / length;
  let squaredSum = 0;
  for (const value of mono) squaredSum += (value - mean) ** 2;
  const variance = squaredSum / length;
  // Avoid amplifying silence, constant DC or a near-silent noise floor into a word.
  if (!Number.isFinite(variance) || variance < 1e-8) return null;
  const scale = 1 / Math.sqrt(variance + 1e-7);
  for (let i = 0; i < length; i++) mono[i] = (mono[i] - mean) * scale;
  return mono;
}
