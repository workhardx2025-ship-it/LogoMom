import { useEffect, useState } from "react";

/** Mount once per unlock, including while the exercise advances to the next word. */
export function ModelReadiness({ recordingPresent }: { recordingPresent: boolean }) {
  const [prepareOnUnlock] = useState(!recordingPresent);
  const [message, setMessage] = useState("Подготавливаем модель…");
  useEffect(() => {
    if (!prepareOnUnlock) return;
    const controller = new AbortController();
    const update = (message: string) => {
      if (!controller.signal.aborted) setMessage(message);
    };
    async function prepare() {
      try {
        const { prepareModel } = await import("@/src/modules/speech/pilot/engine");
        if (controller.signal.aborted) return;
        await prepareModel(update, controller.signal);
        update("Модель готова. Нажмите на микрофон и произнесите слово.");
      } catch {
        update("Предзагрузка не удалась. При обработке записи загрузка повторится.");
      }
    }
    void prepare();
    return () => controller.abort();
  }, [prepareOnUnlock]);

  return prepareOnUnlock && !recordingPresent ? <p role="status">{message}</p> : null;
}
