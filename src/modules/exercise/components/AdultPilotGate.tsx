"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import styles from "./AdultPilotGate.module.css";

const STORAGE_KEY = "logomom.pilot.pin.v1";
const pinPattern = /^[0-9]{4,8}$/;
const JournalKeyContext = createContext<CryptoKey | null>(null);

export function useAdultJournalKey() {
  const key = useContext(JournalKeyContext);
  if (!key) throw new Error("Откройте панель взрослого для доступа к журналу.");
  return key;
}

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function deriveCredentials(pin: string, salt: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]);
  // Keep the existing PIN verifier; derive the encryption key in a separate domain.
  const derive = (domain: string) => crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(domain), iterations: 210000 }, key, 256,
  );
  const [verifier, rawKey] = await Promise.all([derive(salt), derive("logomom.journal.v1:" + salt)]);
  const journalKey = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
  const writingKey = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt"]);
  return { digest: toHex(new Uint8Array(verifier)), journalKey, writingKey };
}

export function AdultPilotGate({
  children, allowSetup = true, openLabel = "Открыть панель взрослого", promptOnMount = false,
  onUnlock, onCredentialChange,
  setupMessage = "Откройте панель и задайте код перед следующей записью.",
}: { children: ReactNode; allowSetup?: boolean; openLabel?: string; setupMessage?: string; promptOnMount?: boolean; onUnlock?: (writingKey: CryptoKey) => void; onCredentialChange?: () => void }) {
  const [unlockedKey, setUnlockedKey] = useState<CryptoKey | null>(null);
  const [view, setView] = useState<"closed" | "enroll" | "unlock" | "open" | "unavailable">("closed");
  const [pin, setPin] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sequence = useRef(0);

  const close = useCallback(() => {
    sequence.current++;
    setUnlockedKey(null);
    setView("closed");
    setPin("");
    setRepeat("");
    setError("");
    setBusy(false);
  }, []);

  useEffect(() => {
    const activeSequence = sequence;
    function onVisibilityChange() {
      if (document.hidden) close();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", close);
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === STORAGE_KEY) {
        close();
        onCredentialChange?.();
      }
    }
    window.addEventListener("storage", onStorage);
    return () => {
      activeSequence.current++;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", close);
      window.removeEventListener("storage", onStorage);
    };
  }, [close, onCredentialChange]);

  const begin = useCallback(() => {
    try {
      if (!window.crypto.subtle) throw new Error();
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved && !allowSetup) {
        setView("unavailable");
        setError(setupMessage);
      } else {
        setView(saved ? "unlock" : "enroll");
      }
    } catch {
      setView("unavailable");
      setError("Для панели откройте приложение по HTTPS или на localhost и разрешите локальное хранилище.");
    }
  }, [allowSetup, setupMessage]);

  useEffect(() => {
    if (!promptOnMount) return;
    const timer = window.setTimeout(begin, 0);
    return () => window.clearTimeout(timer);
  }, [begin, promptOnMount]);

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
      const { digest, journalKey, writingKey } = await deriveCredentials(pin, salt);
      const credential = salt + "." + digest;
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
      setUnlockedKey(journalKey);
      setView("open");
      onUnlock?.(writingKey);
    } catch {
      if (request === sequence.current) setError("Не удалось открыть панель. Проверьте доступ к памяти браузера.");
    } finally {
      if (request === sequence.current) setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Панель взрослого">
      {view === "closed" ? (
        <button type="button" onClick={begin}>{openLabel}</button>
      ) : (
        <>
          <div className={styles.heading}>
            <strong>Панель взрослого</strong>
            <button type="button" onClick={close}>Скрыть и заблокировать</button>
          </div>
          {view === "open" && unlockedKey && (
            <JournalKeyContext.Provider value={unlockedKey}>{children}</JournalKeyContext.Provider>
          )}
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
