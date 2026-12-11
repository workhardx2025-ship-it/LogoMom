export const PILOT_WORD_IDS: readonly string[] = ["ryba", "korova", "topor"];

export function isPilotWord(id: string): boolean {
  return PILOT_WORD_IDS.includes(id);
}
