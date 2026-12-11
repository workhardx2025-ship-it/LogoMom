// Leave a short pause for stops and syllable boundaries inside a word.
export function detectEndOfWord() {
  let firstLoudAt = 0;
  let lastLoudAt: number | null = null;
  let heardSpeech = false;
  return (rms: number, now: number) => {
    if (rms >= 0.012) {
      if (lastLoudAt === null || now - lastLoudAt > 150) firstLoudAt = now;
      lastLoudAt = now;
      if (now - firstLoudAt >= 90) heardSpeech = true;
    }
    return heardSpeech && lastLoudAt !== null && now - lastLoudAt >= 650;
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
