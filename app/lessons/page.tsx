import type { Metadata } from "next";
import { LessonsPageClient } from "./LessonsPageClient";

export const metadata: Metadata = {
  title: "Уроки | ЛогоМама",
  description: "Список подготовленных логопедических занятий.",
};

export default function LessonsPage() {
  return <LessonsPageClient />;
}
