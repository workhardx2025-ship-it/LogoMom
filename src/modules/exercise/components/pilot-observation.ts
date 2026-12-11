import type { WordExercise } from "@/src/modules/content/types";

type Position = NonNullable<WordExercise["targetPosition"]>;

const positionNames: Record<Position, string> = {
  начало: "В начале",
  середина: "В середине",
  конец: "В конце",
};

// Each character in the mask is one model token. A middle run must have another sound on both sides.
const repeatedR: Record<Position, RegExp> = {
  начало: /^rr/,
  середина: /-r{2,}-/,
  конец: /rr$/,
};

export function isPilotRToken(token: string): boolean {
  return token === "r" || token === "ɾ";
}

type PositionObservation =
  | { kind: "empty" | "too-short" | "absent" }
  | { kind: "present"; token: string };

export function observePilotPosition(tokens: string[], position: Position): PositionObservation {
  if (tokens.length === 0) return { kind: "empty" };
  if (position === "середина" && tokens.length < 3) {
    return { kind: "too-short" };
  }

  const section = position === "начало"
    ? tokens.slice(0, 1)
    : position === "конец" ? tokens.slice(-1) : tokens.slice(1, -1);
  const token = section.find(isPilotRToken);
  return token ? { kind: "present", token } : { kind: "absent" };
}

export function describePilotPosition(tokens: string[], position: Position): string {
  const observation = observePilotPosition(tokens, position);
  if (observation.kind === "empty") return "Модель не выделила звуков.";
  if (observation.kind === "too-short") {
    return "Модель выделила меньше трёх звуков. По ним трудно сравнить «р» в середине слова.";
  }
  const location = positionNames[position];
  if (observation.kind === "present") {
    const mask = tokens.map((token) => isPilotRToken(token) ? "r" : "-").join("");
    if (repeatedR[position].test(mask)) {
      return `${location} последовательности модель отметила несколько «р» подряд. При проверке слова игра считает их одним звуком «р».`;
    }
    return `${location} последовательности модель отметила «р» ([${observation.token}]).`;
  }
  return `${location} последовательности модель не выдала метку [r] или [ɾ] для «р».`;
}
