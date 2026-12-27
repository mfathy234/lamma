import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ drags: 0, items: [] as { text?: string }[], moved: (_: { payload: object }) => {} }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => undefined }));
vi.mock("@tauri-apps/api/event", () => ({
  emitTo: async () => undefined,
}));
vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({
    startDragging: async () => void calls.drags++,
    // Only his own window's moves; the main window's must not change where he sits.
    onMoved: async (listener: typeof calls.moved) => ((calls.moved = listener), () => undefined),
  }) }));
vi.mock("@tauri-apps/api/menu", () => ({
  Menu: { new: async ({ items }: { items: { text?: string }[] }) => ((calls.items = items), { popup: async () => undefined }) },
}));

const { Pet } = await import("./Pet");
const { readPlace } = await import("./mar3yLink");
afterEach(cleanup);

it("is dragged by a real move, not by a click, and remembers where he was put", () => {
  render(<Pet />);
  const mar3y = screen.getByRole("button", { name: /^Mar3y,/ });
  fireEvent.pointerDown(mar3y, { button: 0, clientX: 50, clientY: 50 });
  fireEvent.pointerMove(mar3y, { clientX: 51, clientY: 50 });
  expect(calls.drags).toBe(0);
  fireEvent.pointerMove(mar3y, { clientX: 60, clientY: 50 });
  expect(calls.drags).toBe(1);
  calls.moved({ payload: { x: 640, y: -12 } });
  expect(readPlace()).toEqual([640, -12]);
});

it("shows his menu as a real menu, which his small window cannot cut off", async () => {
  render(<Pet />);
  fireEvent.contextMenu(screen.getByRole("button", { name: /^Mar3y,/ }));
  await vi.waitFor(() => expect(calls.items.at(-1)?.text).toBe("Hide Mar3y"));
  expect(screen.queryByRole("menu")).toBeNull();
});
