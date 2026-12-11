import Link from "next/link";

import { getWordById } from "@/src/modules/content/word-repository";
import { PILOT_WORD_IDS } from "@/src/modules/speech/pilot/words";
import { PilotSession } from "./PilotSession";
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
      <PilotSession words={words} />
    </main>
  );
}
