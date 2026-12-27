import { useState, type FormEvent } from "react";
import { lockProblem, unlock, type LockMethod } from "../lock";
import { MARK } from "./artwork";
import { useUi } from "./context";

export function LockScreen({ method }: { readonly method: LockMethod | null }) {
  const { t } = useUi();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const open = async (typed: string | null) => {
    setBusy(true);
    setProblem("");
    try {
      await unlock(typed);
    } catch (error) {
      setProblem(lockProblem(error, t));
      setPin("");
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pin) void open(pin);
  };
  const hello = t("Use Windows Hello", "استخدام Windows Hello");
  return (
    <main className="page-welcome">
      <header className="bar" data-tauri-drag-region />
      <div className="locked">
        <span className="bigmark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: MARK }} />
        <h1>{t("Lamma is locked", "Lamma مقفل")}</h1>
        {method === "pin" ? (
          <form onSubmit={submit}>
            <input
              type="password"
              autoFocus
              autoComplete="off"
              aria-label={t("PIN", "الرمز")}
              placeholder={t("PIN", "الرمز")}
              value={pin}
              onChange={(event) => setPin(event.target.value)}
            />
            <button type="submit" className="primary" disabled={busy || !pin}>
              {t("Unlock", "فتح")}
            </button>
          </form>
        ) : (
          <button type="button" className="primary" autoFocus disabled={busy} onClick={() => void open(null)}>
            {hello}
          </button>
        )}
        <p role="status" className="failed">{problem}</p>
        {method === "pin" && (
          <button type="button" className="quiet-button" disabled={busy} onClick={() => void open(null)}>
            {t("Forgot it? ", "نسيته؟ ")}{hello}
          </button>
        )}
      </div>
    </main>
  );
}
