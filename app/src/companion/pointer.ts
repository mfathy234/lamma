// One pointer listener for every companion on the page, passed on at most once a frame.
type Listener = (x: number, y: number) => void;

const listeners = new Set<Listener>();
let frame = 0;
let x = 0;
let y = 0;

function flush() {
  frame = 0;
  for (const listener of listeners) listener(x, y);
}

function move(event: PointerEvent) {
  x = event.clientX;
  y = event.clientY;
  if (!frame) frame = requestAnimationFrame(flush);
}

export function followPointer(listener: Listener): () => void {
  if (!listeners.size) window.addEventListener("pointermove", move, { passive: true });
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    window.removeEventListener("pointermove", move);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };
}

/** The eyes turn further the further the pointer is, as far as Dawsha lets them. */
export function lookToward(dx: number, dy: number): readonly [number, number] {
  const far = Math.hypot(dx, dy);
  if (far <= 1) return [0, 0];
  const reach = Math.min(far / 200, 1) * 3;
  return [(dx / far) * reach, (dy / far) * reach];
}
