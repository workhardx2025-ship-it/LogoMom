export type LessonMode = "repeat" | "read";

export type LessonEvaluationMode = "target_only" | "full_word";

export type LessonStatus = "planned" | "completed";

export type LessonPlan = {
  id: string;
  title: string;
  studentId: string;
  targetSound: string;
  mode: LessonMode;
  evaluationMode: LessonEvaluationMode;
  wordIds: string[];
  status: LessonStatus;
  createdAt: string;
  updatedAt: string;
};

export type CreateLessonInput = Pick<
  LessonPlan,
  "title" | "studentId" | "targetSound" | "mode" | "evaluationMode" | "wordIds"
>;
