import Link from "next/link";

import { PilotSession } from "./PilotSession";
import styles from "../[id]/lesson.module.css";

export default function SpeechPilotPage() {
  return (
    <main className={styles.page}>
      <div className={styles.contextBar}>
        <Link href="/lessons" className={styles.backLink}>← К списку уроков</Link>
      </div>
      <PilotSession />
    </main>
  );
}
