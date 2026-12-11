import styles from "./RewardPicture.module.css";

type RewardPictureProps = {
  wordId: string;
  label: string;
  fallback: string;
};

function Fish() {
  return (
    <>
      <circle cx="119" cy="94" r="77" fill="#d2eee6" />
      <path d="M37 139q13-9 27-1m101 6q14-7 26-3" fill="none" stroke="#90cbbc" strokeWidth="3" />
      <g className={styles.bubbles} fill="#eefaf4" stroke="#78b8b2" strokeWidth="2.5">
        <circle cx="201" cy="77" r="5" />
        <circle cx="210" cy="59" r="3" />
      </g>
      <g className={styles.fish}>
        <g className={styles.tail} stroke="#a64732" strokeWidth="2.5">
          <path d="M75 91C59 85 43 70 34 71c-5 9 2 22 11 31-4 8-7 17-5 24 11 0 25-11 38-24Z" fill="#ea8059" />
          <path d="m49 87 16 11m-16 15 15-10" fill="none" stroke="#be563b" />
        </g>
        <path d="M92 75c1-14 9-27 21-33 10 5 19 14 26 26m-27 55c0 11 5 18 13 22 8-4 15-11 18-21" fill="#ea8059" stroke="#a64732" strokeWidth="2.5" />
        <path d="M65 98c13-23 39-39 70-36 25 2 43 15 52 33-10 22-33 36-59 35-27-1-49-14-63-32Z" fill="#f3b354" stroke="#885139" strokeWidth="3" />
        <path d="M74 99c17 16 34 27 59 27 16 0 27-5 38-13-19 6-37 5-51 1-19-6-30-13-46-15Z" fill="#ffcf83" />
        <path d="M112 92c-6 2-12 8-14 15 7 1 17-2 23-10" fill="#de7951" stroke="#a65a3c" strokeWidth="2.5" />
        <path d="M137 77c-7 10-8 22-2 32" fill="none" stroke="#c57e4a" strokeWidth="2.5" />
        <circle cx="157" cy="86" r="6" fill="#353c3a" />
        <circle cx="159" cy="84" r="1.7" fill="#fff6da" />
        <path d="M172 99q5 4 11 0" fill="none" stroke="#885139" strokeWidth="2.5" />
      </g>
    </>
  );
}

function Cow() {
  return (
    <>
      <circle cx="120" cy="94" r="77" fill="#f4e8c9" />
      <g stroke="#684e43" strokeWidth="3">
        <g className={styles.ear}>
          <path d="M85 76C70 62 48 59 32 68c4 19 20 30 39 27 9-2 14-9 14-19Z" fill="#93664e" />
          <path d="M43 73q16-2 29 10c-12 5-22 0-29-10Z" fill="#eaa19a" stroke="none" />
        </g>
        <path d="M154 76c15-14 36-17 53-8-4 19-21 30-40 27-9-2-14-9-13-19Z" fill="#fff8e9" />
        <path d="M195 73q-16-2-29 10c12 5 22 0 29-10Z" fill="#eaa19a" stroke="none" />
        <path d="M84 65c-11-8-16-20-13-32 10 11 19 15 29 15Zm71 0c11-8 16-20 13-32-10 11-19 15-29 15Z" fill="#dfb37c" />
        <path d="M74 82c0-25 16-41 45-41 30 0 48 16 48 41 0 26-15 58-26 67H97c-10-10-23-40-23-67Z" fill="#fff8e9" />
      </g>
      <path d="M77 79c1-12 5-20 13-26 11 2 21 9 22 20 2 11-4 23-13 25-10 3-17-1-21-6Z" fill="#93664e" />
      <path d="M103 56q-8-5-7-13c7 3 12 3 15 0 6-6 16-7 26-5-4 2-6 5-7 7 5-1 10-1 15 1-6 3-9 8-16 10" fill="#93664e" />
      <g fill="#382f31">
        <ellipse cx="97" cy="85" rx="4.3" ry="5.6" />
        <ellipse cx="143" cy="85" rx="4.3" ry="5.6" />
      </g>
      <g fill="#fff8e9">
        <circle cx="98.3" cy="83.4" r="1.2" />
        <circle cx="144.3" cy="83.4" r="1.2" />
      </g>
      <path d="M82 124c0-14 14-23 38-23 25 0 39 9 39 23 0 18-16 30-39 30s-38-12-38-30Z" fill="#eeb2a7" stroke="#684e43" strokeWidth="3" />
      <g fill="#925e5c">
        <ellipse cx="101" cy="120" rx="4" ry="5" transform="rotate(-24 101 120)" />
        <ellipse cx="139" cy="120" rx="4" ry="5" transform="rotate(24 139 120)" />
      </g>
      <path d="M109 138q11 7 22-1" fill="none" stroke="#925e5c" strokeWidth="2.6" />
    </>
  );
}

function Axe() {
  return (
    <>
      <circle cx="120" cy="94" r="77" fill="#dfe9f3" />
      <g stroke="#765039" strokeWidth="3">
        <path d="M65 145c20-17 37-39 54-66l20-35 12 8-20 35c-15 28-35 51-52 72-4 4-9 2-14-2-4-3-4-8 0-12Z" fill="#d7985d" />
        <path d="M75 150c17-17 32-37 44-56m-8 23 7-10" fill="none" stroke="#a57046" strokeWidth="2.2" />
      </g>
      <path d="m111 49 12-17 26 15c11 5 25 9 40 7 3 18-5 39-21 52-5-11-14-21-25-27l-34-18c-2-4-1-8 2-12Z" fill="#7597a2" stroke="#405966" strokeWidth="3" />
      <path d="m121 40 22 13-10 17-19-10q-3-10 7-20Z" fill="#527586" />
      <path d="M180 58c-1 13-8 28-17 36l5 8c14-12 20-30 19-45Z" fill="#d6e8e7" />
      <path d="M148 55q12 6 22 6m-20 0 8 4" fill="none" stroke="#9fbcc1" strokeWidth="2.8" />
      <path className={styles.glint} d="M186 39c0 6-2 9-7 10 5 1 7 4 7 10 1-6 3-9 8-10-5-1-7-4-8-10Z" fill="#fffdf3" stroke="#7899a5" strokeWidth="1.6" />
    </>
  );
}

const illustrations: Partial<Record<string, typeof Fish>> = {
  ryba: Fish,
  korova: Cow,
  topor: Axe,
};

export function RewardPicture({ wordId, label, fallback }: RewardPictureProps) {
  const Illustration = illustrations[wordId];
  if (!Illustration) {
    return <span className={styles.fallback} role="img" aria-label={label}>{fallback}</span>;
  }

  return (
    <svg
      className={styles.picture}
      role="img"
      aria-label={label}
      viewBox="0 0 240 188"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Illustration />
    </svg>
  );
}
