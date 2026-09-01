import { LessonBuilder } from "./LessonBuilder";

type NewLessonPageProps = {
  searchParams: Promise<{ studentId?: string | string[] }>;
};

export default async function NewLessonPage({ searchParams }: NewLessonPageProps) {
  const params = await searchParams;
  const requestedStudentId = Array.isArray(params.studentId)
    ? params.studentId[0]
    : params.studentId;

  return <LessonBuilder initialStudentId={requestedStudentId ?? ""} />;
}
