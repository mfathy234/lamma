/** Settings for the app lock. */
import { useState, type FormEvent } from "react";
import { LOCK_AFTER, guardsLess, lockNow, lockProblem, setLock, setLockAfter, type LockMethod, type LockState } from "../lock";
import { useUi } from "./context";
import { Select } from "./Select";

type Wish = LockMethod | "off";

export function Security({ lock }: { readonly lock: LockState }) {
  const { t } = useUi();
  const [wish, setWish] = useState<Wish | null>(null);
  /** A longer wait, which needs the PIN first. */
  const [longer, setLonger] = useState<number | null>(null);
  const [proof, setProof] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const hasPin = lock.method === "pin";
  const now: Wish = lock.method ?? "off";
  const names: Readonly<Record<Wish, string>> = { off: t("Off", "إيقاف"), hello: "Windows Hello", pin: t("PIN", "رمز") };

  const forget = () => {
    setWish(null);
    setLonger(null);
    setProblem("");
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem("");
    try {
      await work();
      forget();
    } catch (error) {
      setProblem(lockProblem(error, t));
    } finally {
      setBusy(false);
      setProof("");
      setPin("");
      setAgain("");
    }
  };
  const apply = (next: Wish) =>
    run(() => setLock(next === "off" ? null : next, next === "pin" ? pin : null, hasPin ? proof : null));
  const wait = (minutes: number) => {
    forget();
    if (hasPin && guardsLess(lock.after, minutes)) setLonger(minutes);
    else void run(() => setLockAfter(minutes, null));
  };
  const choose = (next: Wish) => {
    forget();
    // Only a PIN has to be typed; Windows asks by itself.
    if (hasPin || next === "pin") setWish(next);
    else if (next !== now) void apply(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!wish) return;
    if (wish === "pin" && pin !== again) setProblem(t("The two PINs are not the same.", "الرمزان غير متطابقين."));
    else void apply(wish);
  };
  const field = (label: string, value: string, set: (value: string) => void) => (
    <input type="password" autoComplete="off" aria-label={label} placeholder={label} value={value} onChange={(event) => set(event.target.value)} />
  );
  const minutes = (n: number) => (n === 0 ? t("Never", "أبدًا") : n === 60 ? t("1 hour", "ساعة") : t(`${n} min`, `${n} دقيقة`));
  return (
    <>
      <div className="setting">
        <span className="what">
          <b>{t("App lock", "قفل التطبيق")}</b>
          <small>{t("Asks who you are when Lamma starts and when you lock it.", "يتحقق من هويتك عند بدء Lamma وعند قفله.")}</small>
        </span>
        <div className="segment" role="group" aria-label={t("App lock", "قفل التطبيق")}>
          {(["off", "hello", "pin"] as const).map((id) => (
            <button key={id} type="button" aria-pressed={(wish ?? now) === id} disabled={busy} onClick={() => choose(id)}>
              {names[id]}
            </button>
          ))}
        </div>
      </div>
      {wish && (
        <form className="pinform" onSubmit={submit}>
          {hasPin && field(t("Current PIN", "الرمز الحالي"), proof, setProof)}
          {wish === "pin" && field(t("New PIN", "الرمز الجديد"), pin, setPin)}
          {wish === "pin" && field(t("New PIN again", "الرمز الجديد مرة أخرى"), again, setAgain)}
          <button type="submit" className="primary" disabled={busy}>
            {wish === "off" ? t("Turn off the lock", "إيقاف القفل") : t(`Use ${names[wish]}`, `استخدام ${names[wish]}`)}
          </button>
          <button type="button" className="secondary" onClick={forget}>
            {t("Cancel", "إلغاء")}
          </button>
        </form>
      )}
      <p role="status" className="failed">{problem}</p>
      {lock.method && (
        <>
          <div className="setting">
            <b>{t("Lock when I am away for", "القفل عند غيابي لمدة")}</b>
            <Select
              label={t("Lock when I am away for", "القفل عند غيابي لمدة")}
              value={longer ?? lock.after}
              disabled={busy}
              options={LOCK_AFTER.map((n) => ({ value: n as number, label: minutes(n) }))}
              onChange={wait}
            />
          </div>
          {longer !== null && (
            <form className="pinform" onSubmit={(event) => { event.preventDefault(); void run(() => setLockAfter(longer, proof)); }}>
              {field(t("Current PIN", "الرمز الحالي"), proof, setProof)}
              <button type="submit" className="primary" disabled={busy || !proof}>{t("Change the time", "تغيير المدة")}</button>
              <button type="button" className="secondary" onClick={forget}>{t("Cancel", "إلغاء")}</button>
            </form>
          )}
          <div className="setting">
            <span className="what">
              <b>{t("Lock now", "القفل الآن")}</b>
              <small>{t("Also Ctrl+L, or the icon next to the clock.", "أو Ctrl+L، أو من الأيقونة بجوار الساعة.")}</small>
            </span>
            <button type="button" className="secondary" onClick={() => void lockNow().catch(() => setProblem(lockProblem("", t)))}>
              {t("Lock Lamma", "قفل Lamma")}
            </button>
          </div>
        </>
      )}
      <p className="note">
        {t(
          "The lock hides everything in Lamma, and notifications then leave out the message text. It does not encrypt what the websites keep on this computer; your Windows password protects that.",
          "يخفي القفل كل ما في Lamma، وتظهر الإشعارات حينها دون نص الرسالة. لكنه لا يشفّر ما تحفظه المواقع على هذا الجهاز؛ فذلك تحميه كلمة مرور ويندوز.",
        )}
      </p>
    </>
  );
}
