/** Our own dropdown: the browser's opens a plain Windows list that no theme reaches. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "./parts";

export interface Option<T extends string | number> {
  readonly value: T;
  readonly label: string;
  readonly before?: ReactNode;
  /** For a label that shows what it names, such as a font. */
  readonly style?: CSSProperties;
}

interface Props<T extends string | number> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly Option<T>[];
  readonly disabled?: boolean;
  readonly onChange: (value: T) => void;
}

const GAP = 6;
const EDGE = 12;
const TYPING = 700;

export function Select<T extends string | number>({ label, value, options, disabled = false, onChange }: Props<T>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const chosen = Math.max(0, options.findIndex((option) => option.value === value));
  const [at, setAt] = useState(chosen);
  const current = options[chosen];

  useLayoutEffect(() => {
    const node = list.current;
    const face = button.current;
    if (!open || !node || !face) return;
    // Above everything, also above a dialog.
    node.showPopover?.();
    const box = face.getBoundingClientRect();
    const below = innerHeight - box.bottom - GAP - EDGE;
    const above = box.top - GAP - EDGE;
    const up = node.scrollHeight > below && above > below;
    node.style.minWidth = `${box.width}px`;
    node.style.maxHeight = `${Math.min(340, up ? above : below)}px`;
    const { width, height } = node.getBoundingClientRect();
    const start = document.documentElement.dir === "rtl" ? box.right - width : box.left;
    node.style.left = `${Math.max(EDGE, Math.min(start, innerWidth - width - EDGE))}px`;
    node.style.top = `${up ? box.top - GAP - height : box.bottom + GAP}px`;
    node.dataset.up = String(up);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!(event.target instanceof Node && list.current?.contains(event.target))) setOpen(false);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${at}`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, at, id]);

  const show = () => {
    setAt(chosen);
    setOpen(true);
  };
  const pick = (index: number) => {
    setOpen(false);
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
  };
  const find = (letter: string) => {
    const now = Date.now();
    const text = (now - typed.current.at < TYPING ? typed.current.text : "") + letter.toLocaleLowerCase();
    typed.current = { text, at: now };
    const found = options.findIndex((option) => option.label.toLocaleLowerCase().startsWith(text));
    if (found >= 0) setAt(found);
  };
  const keys = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.key === "Tab") return;
    const moves: Readonly<Record<string, number>> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 };
    const to = moves[event.key];
    const typing = typed.current.text !== "" && Date.now() - typed.current.at < TYPING;
    const confirms = event.key === "Enter" || (event.key === " " && !(open && typing));
    if (!open) {
      if (to === undefined && !confirms) return;
      show();
    } else if (to !== undefined) setAt(Math.max(0, Math.min(options.length - 1, to)));
    else if (confirms) pick(at);
    else if (event.key === "Escape") setOpen(false);
    else if (event.key.length === 1) find(event.key);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        className="select"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={keys}
        onBlur={() => setOpen(false)}
      >
        {current?.before}
        <span style={current?.style}>{current?.label}</span>
        <Icon name="down" size={13} />
      </button>
      {open && (
        // Pressing it must not take the focus from the button, which would close it.
        <div ref={list} id={id} className="options" role="listbox" aria-label={label} popover="manual" onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}>
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === chosen}
              data-active={index === at || undefined}
              onPointerMove={() => setAt(index)}
              onClick={() => pick(index)}
            >
              {option.before}
              <span style={option.style}>{option.label}</span>
              {index === chosen && <Icon name="check" size={14} />}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
