/** Greedy CTC for a single recording. The vocabulary uses ids 0–3 for control tokens. */
export function decodePhonemes(logits, vocabulary) {
  const [batch, frames, classes] = logits.dims;
  if (batch !== 1 || classes !== vocabulary.length || logits.data.length !== frames * classes) {
    throw new Error("Выход модели не соответствует словарю фонем.");
  }
  const tokens = [];
  let previous = -1;
  for (let frame = 0; frame < frames; frame++) {
    const offset = frame * classes;
    let best = 0;
    for (let id = 1; id < classes; id++) {
      if (logits.data[offset + id] > logits.data[offset + best]) best = id;
    }
    // Drop the CTC blank *after* comparing neighbouring frames. r, blank, r is two tokens.
    if (best !== previous && best >= 4) tokens.push(vocabulary[best]);
    previous = best;
  }
  return tokens;
}
