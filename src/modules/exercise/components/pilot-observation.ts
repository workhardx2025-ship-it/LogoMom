import type { WordExercise } from "@/src/modules/content/types";

type Position = WordExercise["targetPosition"];

const positionNames: Record<Position, string> = {
  начало: "В начале",
  середина: "В середине",
  конец: "В конце",
};

export function isPilotRToken(token: string): boolean {
  return token === "r" || token === "ɾ";
}

export function describePilotPosition(tokens: string[], position: Position): string {
  if (tokens.length === 0) return "Модель не выделила звуков.";
  if (position === "середина" && tokens.length < 3) {
    return "Модель выделила меньше трёх звуков. По ним трудно сравнить «р» в середине слова.";
  }

  const section = position === "начало"
    ? tokens.slice(0, 1)
    : position === "конец" ? tokens.slice(-1) : tokens.slice(1, -1);
  const found = section.find(isPilotRToken);
  const location = positionNames[position];
  if (found) return `${location} последовательности модель отметила «р» ([${found}]).`;
  return `${location} последовательности модель не выдала метку [r] или [ɾ] для «р».`;
}
