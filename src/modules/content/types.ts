export type EvaluationMode = "target_only" | "full_word";

export type WordExercise = {
  id: string;
  word: string;
  theme: string;
  targetPhoneme: string;
  targetPosition: "начало" | "середина" | "конец" | null;
  rewardSymbol: string;
  prompt: string;
  rules: {
    mode: EvaluationMode;
    minimumTargetScore: number;
  };
};
