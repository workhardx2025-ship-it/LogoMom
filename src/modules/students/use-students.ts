"use client";

import { useCallback, useEffect, useState } from "react";

import {
  createStudent,
  getStudents,
  setStudentStatus,
  subscribeToStudents,
} from "./student-store";
import type { CreateStudentInput, Student, StudentStatus } from "./types";

export type StudentsStore = {
  students: Student[];
  isHydrated: boolean;
  error: string | null;
  addStudent: (input: CreateStudentInput) => Student;
  changeStatus: (id: string, status: StudentStatus) => Student | null;
  reload: () => void;
};

export const useStudentsStore = (): StudentsStore => {
  const [students, setStudents] = useState<Student[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    try {
      setStudents(getStudents());
      setError(null);
    } catch {
      setError("Не удалось прочитать журнал на этом устройстве.");
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToStudents(reload);
    const hydrationTask = window.setTimeout(reload, 0);

    return () => {
      window.clearTimeout(hydrationTask);
      unsubscribe();
    };
  }, [reload]);

  const addStudent = useCallback((input: CreateStudentInput) => createStudent(input), []);
  const changeStatus = useCallback(
    (id: string, status: StudentStatus) => setStudentStatus(id, status),
    [],
  );

  return { students, isHydrated, error, addStudent, changeStatus, reload };
};
