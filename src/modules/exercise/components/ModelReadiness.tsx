import { useEffect, useState } from "react";

/** Keep preparation alive for the lesson when the adult hides the private view. */
export function useModelReadiness(prepareOnUnlock: boolean) {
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

  return message;
}
