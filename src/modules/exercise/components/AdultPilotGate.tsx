"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import styles from "./AdultPilotGate.module.css";

const STORAGE_KEY = "logomom.pilot.pin.v1";
const pinPattern = /^[0-9]{4,8}$/;

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function pinDigest(pin: string, salt: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 210000 },
    key, 256,
  );
  return toHex(new Uint8Array(bits));
}

export function AdultPilotGate({
  children, allowSetup = true,
}: { children: ReactNode; allowSetup?: boolean }) {
  const [view, setView] = useState<"closed" | "enroll" | "unlock" | "open" | "unavailable">("closed");
  const [pin, setPin] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sequence = useRef(0);

  function close() {
    sequence.current++;
    setView("closed");
    setPin("");
    setRepeat("");
    setError("");
    setBusy(false);
  }

  useEffect(() => {
    const activeSequence = sequence;
    function onVisibilityChange() {
      if (document.hidden) close();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", close);
    window.addEventListener("storage", close);
    return () => {
      activeSequence.current++;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", close);
      window.removeEventListener("storage", close);
    };
  }, []);

  function begin() {
    try {
      if (!window.crypto.subtle) throw new Error();
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved && !allowSetup) {
        setView("unavailable");
        setError("Сначала нажмите «Повторить» и задайте код до новой записи.");
      } else {
        setView(saved ? "unlock" : "enroll");
      }
    } catch {
      setView("unavailable");
      setError("Для панели откройте приложение по HTTPS или на localhost и разрешите локальное хранилище.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!pinPattern.test(pin) || (view === "enroll" && pin !== repeat)) {
      setError(view === "enroll" && pin !== repeat ? "Коды различаются. Введите их ещё раз." : "Введите от 4 до 8 цифр.");
      return;
    }
    const request = ++sequence.current;
    setBusy(true);
    setError("");
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const enrolling = view === "enroll" && allowSetup && saved === null;
      const salt = enrolling ? toHex(crypto.getRandomValues(new Uint8Array(16))) : saved?.split(".")[0];
      if (!salt) throw new Error();
      const credential = salt + "." + await pinDigest(pin, salt);
      if (request !== sequence.current) return;
      if (enrolling && localStorage.getItem(STORAGE_KEY) === null) {
        localStorage.setItem(STORAGE_KEY, credential);
      } else if (credential !== localStorage.getItem(STORAGE_KEY)) {
        setError("Код не подошёл.");
        setPin("");
        return;
      }
      setPin("");
      setRepeat("");
      setView("open");
    } catch {
      if (request === sequence.current) setError("Не удалось открыть панель. Проверьте доступ к памяти браузера.");
    } finally {
      if (request === sequence.current) setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Панель взрослого">
      {view === "closed" ? (
        <button type="button" onClick={begin}>Открыть панель взрослого</button>
      ) : (
        <>
          <div className={styles.heading}>
            <strong>Панель взрослого</strong>
            <button type="button" onClick={close}>Скрыть и заблокировать</button>
          </div>
          {view === "open" && children}
          {(view === "unlock" || view === "enroll") && (
            <form className={styles.form} onSubmit={submit}>
              <label>
                {view === "enroll" ? "Придумайте код взрослого для этого браузера (4–8 цифр)" : "Код взрослого"}
                <input type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{4,8}"
                  value={pin} maxLength={8} required onChange={(e) => setPin(e.target.value)} />
              </label>
              {view === "enroll" && (
                <label>Повторите код
                  <input type="password" autoComplete="off" inputMode="numeric" pattern="[0-9]{4,8}"
                    value={repeat} maxLength={8} required onChange={(e) => setRepeat(e.target.value)} />
                </label>
              )}
              <button type="submit" disabled={busy}>{view === "enroll" ? "Сохранить код" : "Открыть"}</button>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
