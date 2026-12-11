const MIN_VOICE_MS = 90;
const END_PAUSE_MS = 650;

export function detectEndOfWord() {
  let firstLoudAt = 0;
  let lastLoudAt: number | null = null;
  let roomLevel: number | null = null;
  let heardSpeech = false;
  return (rms: number, now: number) => {
    // AudioContext can deliver digital silence while the microphone starts.
    // Cap the initial estimate so speaking on the first frame still works.
    if (roomLevel === null && rms > 0) roomLevel = Math.min(rms, 0.009);
    const floor = roomLevel ?? 0;
    const threshold = heardSpeech ? Math.max(0.004, floor * 1.8) : Math.max(0.005, floor * 2.8);
    if (rms >= threshold) {
      if (lastLoudAt === null || now - lastLoudAt > 150) firstLoudAt = now;
      lastLoudAt = now;
      if (now - firstLoudAt >= MIN_VOICE_MS) heardSpeech = true;
    } else if (!heardSpeech && roomLevel !== null) {
      roomLevel += (rms - roomLevel) * 0.12;
    }
    return heardSpeech && lastLoudAt !== null && now - lastLoudAt >= END_PAUSE_MS;
  };
}

export function watchForEndOfWord(stream: MediaStream, onEnd: () => void): () => void {
  let context: AudioContext | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    clearInterval(timer);
    if (context && context.state !== "closed") void context.close().catch(() => {});
    context = undefined;
  };
  try {
    context = new AudioContext();
    const meter = context.createAnalyser();
    meter.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const ended = detectEndOfWord();
    timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      if (ended(Math.sqrt(sum / samples.length), performance.now())) {
        stop();
        onEnd();
      }
    }, 40);
    if (context.state === "suspended") void context.resume().catch(stop);
  } catch {
    // Recording still supports the stop button and the eight-second limit.
    stop();
  }
  return stop;
}
