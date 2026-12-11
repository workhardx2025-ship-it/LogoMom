import Link from "next/link";

import { getWordById } from "@/src/modules/content/word-repository";
import { ExercisePlayer } from "@/src/modules/exercise/components/ExercisePlayer";
import { PILOT_WORD_IDS } from "@/src/modules/speech/pilot/words";
import styles from "../[id]/lesson.module.css";

export default function SpeechPilotPage() {
  const words = PILOT_WORD_IDS.map((id) => {
    const word = getWordById(id);
    if (!word) throw new Error(`В словаре отсутствует упражнение ${id}`);
    return word;
  });

  return (
    <main className={styles.page}>
      <div className={styles.contextBar}>
        <Link href="/lessons" className={styles.backLink}>← К списку уроков</Link>
      </div>
      <p className={styles.pilotIntro}>
        Перед первой записью задайте код в панели взрослого под карточкой слова.
        После записи откройте её снова, чтобы сравнить свою оценку с моделью.
      </p>
      <ExercisePlayer words={words} lessonTitle="Звук «р» в трёх словах" speechPilot />
    </main>
  );
}
