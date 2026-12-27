import { appWindow } from "../bridge";
import type { Quiet } from "../useNotifications";
import { useUi } from "./context";
import { Icon } from "./parts";

interface Props {
  readonly quiet: Quiet | null;
  readonly bellOpen: boolean;
  /** Without it there is no bell. */
  readonly onBell?: () => void;
}

/** The bell and the window buttons, at the end of every page's top row. */
export function Controls({ quiet, bellOpen, onBell }: Props) {
  const { t } = useUi();
  const bell = quiet ? t("Notifications, quiet", "الإشعارات، صامتة") : t("Notifications", "الإشعارات");
  const control = (label: string, icon: "min" | "max" | "close", act: () => Promise<void>) => (
    <button
      type="button"
      className="sys"
      aria-label={label}
      onClick={() => act().catch((error: unknown) => console.error(`could not ${icon} the window`, error))}
    >
      <Icon name={icon} size={icon === "max" ? 13 : 15} />
    </button>
  );
  return (
    <div className="controls">
      {onBell && <button
        type="button"
        className={quiet ? "tool bell quiet" : "tool bell"}
        aria-label={bell}
        title={bell}
        aria-expanded={bellOpen}
        onClick={onBell}
      >
        <Icon name={quiet ? "belloff" : "bell"} size={19} filled={bellOpen} />
      </button>}
      {control(t("Minimize", "تصغير"), "min", appWindow.minimize)}
      {control(t("Maximize", "تكبير"), "max", appWindow.toggleMaximize)}
      {control(t("Close", "إغلاق"), "close", appWindow.close)}
    </div>
  );
}
