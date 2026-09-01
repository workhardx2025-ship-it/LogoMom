export type StudentStatus = "active" | "paused" | "archived";

/**
 * A deliberately small, local-first student profile.
 *
 * The prototype stores no contact details, diagnosis, audio, or other sensitive
 * information. Lesson attempts can refer to the stable `id` without copying the
 * rest of the profile.
 */
export type Student = {
  id: string;
  name: string;
  age?: number;
  targetSounds: string[];
  notes: string;
  status: StudentStatus;
  completedLessons: number;
  lastLessonAt?: string;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
};

export type CreateStudentInput = {
  name: string;
  age?: number;
  targetSounds: string[];
  notes?: string;
  status?: Exclude<StudentStatus, "archived">;
};

export type StudentUpdate = Partial<
  Pick<
    Student,
    "name" | "age" | "targetSounds" | "notes" | "status" | "completedLessons" | "lastLessonAt"
  >
>;

export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  active: "Активен",
  paused: "На паузе",
  archived: "В архиве",
};
