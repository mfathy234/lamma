import { useEffect, useRef, type KeyboardEvent } from "react";
import { menuName, TREATS } from "./words";
import type { Language, TreatId } from "./types";

interface Props {
  readonly id: string;
  readonly language: Language;
  readonly onPick: (treat: TreatId) => void;
  /** `refocus` is false when focus has already gone elsewhere. */
  readonly onClose: (refocus: boolean) => void;
}

export function TreatMenu({ id, language, onPick, onClose }: Props) {
  const menu = useRef<HTMLDivElement>(null);
  const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];

  useEffect(() => {
    items()[0]?.focus();
    const outside = (event: PointerEvent) => {
      if (!menu.current?.parentElement?.contains(event.target as Node)) onClose(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [onClose]);

  const keys = (event: KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to: Record<string, number> = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    };
    const next = to[event.key];
    if (next !== undefined) {
      event.preventDefault();
      all[next]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    } else if (event.key === "Tab") {
      onClose(true);
    }
  };

  return (
    <div
      ref={menu}
      id={id}
      role="menu"
      aria-label={menuName(language)}
      className="cc-menu"
      onKeyDown={keys}
      onContextMenu={(event) => event.preventDefault()}
    >
      {TREATS.map((treat) => (
        <button key={treat.id} type="button" role="menuitem" tabIndex={-1} onClick={() => onPick(treat.id)}>
          {treat.label[language]}
        </button>
      ))}
    </div>
  );
}
