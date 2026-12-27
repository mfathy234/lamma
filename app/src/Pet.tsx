/** The page inside Mar3y's own window: press and drag him anywhere, click to pet, right-click for his menu. */
import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";
import { Menu } from "@tauri-apps/api/menu";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useSyncExternalStore, type PointerEvent } from "react";
import { Mar3y, TREATS, type TreatId } from "./companion";
import { readMood, savePlace } from "./mar3yLink";
import { loadPrefs } from "./prefs";

const SIZE = 118;
/** A press that moves less than this is a click. */
const SLACK = 4;

const follow = (change: () => void) => {
  window.addEventListener("storage", change);
  return () => window.removeEventListener("storage", change);
};
const report = (error: unknown) => console.error("Mar3y's window", error);

export function Pet() {
  const mood = useSyncExternalStore(follow, readMood);
  const language = useSyncExternalStore(follow, () => loadPrefs().language);
  const pressed = useRef<readonly [number, number] | null>(null);

  useEffect(() => {
    const stop = getCurrentWindow().onMoved(({ payload }) => savePlace(payload.x, payload.y));
    stop.catch(report);
    return () => void stop.then((unlisten) => unlisten()).catch(() => undefined);
  }, []);

  const move = (event: PointerEvent) => {
    const from = pressed.current;
    if (!from || Math.hypot(event.clientX - from[0], event.clientY - from[1]) < SLACK) return;
    pressed.current = null;
    getCurrentWindow().startDragging().catch(report);
  };

  const showMenu = async (give: (treat: TreatId) => void) => {
    const text = (en: string, ar: string) => (language === "ar" ? ar : en);
    const menu = await Menu.new({
      items: [
        ...TREATS.map((treat) => ({ text: treat.label[language], action: () => give(treat.id) })),
        { item: "Separator" as const },
        { text: text("Open Lamma", "فتح Lamma"), action: () => void invoke("show_main_window").catch(report) },
        { text: text("Hide Mar3y", "إخفاء مرعي"), action: () => void emitTo("ui", "mar3y-hide").catch(report) },
      ],
    });
    await menu.popup();
  };

  return (
    <div
      className="pet-window"
      onPointerDown={(event) => (pressed.current = event.button === 0 ? [event.clientX, event.clientY] : null)}
      onPointerMove={move}
      onPointerUp={() => (pressed.current = null)}
    >
      <Mar3y mood={mood} size={SIZE} language={language} onMenu={(give) => void showMenu(give).catch(report)} />
    </div>
  );
}
