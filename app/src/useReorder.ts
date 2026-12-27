/** Drag to change an order, with the pointer or with Alt and the arrow keys. */
import { useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

/** Moving less than this is still a click. */
const THRESHOLD = 6;
const EDGE = 36;

export function moved<T>(items: readonly T[], from: number, to: number): readonly T[] {
  const item = items[from];
  if (item === undefined || to < 0 || to >= items.length || from === to) return items;
  const rest = items.toSpliced(from, 1);
  return rest.toSpliced(to, 0, item);
}

interface Drag {
  readonly from: number;
  readonly to: number;
  readonly by: number;
  /** How far the others make room. */
  readonly room: number;
}

interface Start {
  readonly from: number;
  readonly y: number;
  readonly scrolled: number;
  readonly boxes: readonly { readonly top: number; readonly height: number }[];
}

/** `onOrder` also learns which item moved, so it can be said aloud. */
export function useReorder<T extends string>(items: readonly T[], onOrder: (items: readonly T[], item: T) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const start = useRef<Start | null>(null);
  const dragged = useRef(false);

  const end = (keep: boolean) => {
    if (keep && drag && drag.from !== drag.to) onOrder(moved(items, drag.from, drag.to), items[drag.from] as T);
    start.current = null;
    setDrag(null);
  };
  /** For the element around the items, which is also the one that scrolls. */
  const list = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      dragged.current = false;
      end(false);
      const item = (event.target as Element).closest<HTMLElement>("[data-item]");
      if (!item || event.button !== 0) return;
      const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-item]")];
      start.current = {
        from: all.indexOf(item),
        y: event.clientY,
        scrolled: event.currentTarget.scrollTop,
        boxes: all.map((one) => one.getBoundingClientRect()).map(({ top, height }) => ({ top, height })),
      };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const from = start.current;
      if (!from) return;
      // The button was let go somewhere we could not see it.
      if (!(event.buttons & 1)) return end(false);
      const moved = event.clientY - from.y;
      if (!dragged.current && Math.abs(moved) < THRESHOLD) return;
      const node = event.currentTarget;
      if (!dragged.current) {
        dragged.current = true;
        // Websites lie next to the dock and would otherwise swallow the pointer.
        node.setPointerCapture(event.pointerId);
      }
      const { top, bottom } = node.getBoundingClientRect();
      if (event.clientY < top + EDGE) node.scrollTop -= 8;
      else if (event.clientY > bottom - EDGE) node.scrollTop += 8;
      const by = moved + node.scrollTop - from.scrolled;
      const own = from.boxes[from.from];
      if (!own) return;
      const middle = own.top + own.height / 2 + by;
      const passed = (box: { readonly top: number; readonly height: number }, index: number) =>
        index < from.from ? middle < box.top + box.height / 2 : index > from.from && middle > box.top + box.height / 2;
      const crossed = from.boxes.filter(passed).length;
      setDrag({ from: from.from, to: by < 0 ? from.from - crossed : from.from + crossed, by, room: own.height + 2 });
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onClickCapture: (event: MouseEvent) => {
      if (!dragged.current) return;
      dragged.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      const item = (event.target as Element).closest<HTMLElement>("[data-item]");
      if (!step || !event.altKey || !item) return;
      event.preventDefault();
      const from = items.indexOf(item.dataset.item as T);
      onOrder(moved(items, from, from + step), items[from] as T);
    },
  };
  /** For each item. */
  const place = (index: number): { readonly style?: CSSProperties; readonly "data-dragged"?: true } => {
    if (!drag) return {};
    if (index === drag.from) return { style: { translate: `0 ${drag.by}px` }, "data-dragged": true };
    const makesRoom = index > drag.from ? index <= drag.to : index >= drag.to;
    return { style: { translate: `0 ${makesRoom ? (index > drag.from ? -drag.room : drag.room) : 0}px` } };
  };
  return { list, place, dragging: drag !== null };
}
