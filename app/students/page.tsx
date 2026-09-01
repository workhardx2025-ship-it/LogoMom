import type { Metadata } from "next";

import { StudentsPageClient } from "./StudentsPageClient";

export const metadata: Metadata = {
  title: "Журнал учеников — ЛогоМама",
  description: "Локальный журнал учеников и подготовка персональных занятий.",
};

export default function StudentsPage() {
  return <StudentsPageClient />;
}
