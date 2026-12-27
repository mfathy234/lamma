// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mar3y } from "./index";
import { createPlayer } from "./player";
import type { Pose } from "./types";

const reduceMotion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", () => ({ matches: reduce, addEventListener() {}, removeEventListener() {} }));

const art = (container: HTMLElement) => container.querySelector("svg g")?.innerHTML ?? "";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the treat menu", () => {
  const show = () => render(<Mar3y mood="idle" size={128} language="en" />);
  const character = () => screen.getByRole("button", { name: /^Mar3y, on his sofa/ });
  const focused = () => document.activeElement?.textContent;

  beforeEach(() => reduceMotion(false));

  it.each(["{Shift>}{F10}{/Shift}", "{ContextMenu}"])("opens with %s, walks and closes back", async (keys) => {
    const user = userEvent.setup();
    show();
    character().focus();
    await user.keyboard(keys);
    expect(screen.getAllByRole("menuitem")).toHaveLength(5);
    expect(focused()).toBe("Rub his belly");
    await user.keyboard("{ArrowUp}");
    expect(focused()).toBe("Give him a ful sandwich");
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(focused()).toBe("Hand him the remote");
    await user.keyboard("{End}{Home}{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(character());
  });

  it("opens from its button and by right-click, and closes on a press outside", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("button", { name: "Bring Mar3y something" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.contextMenu(character());
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(character());
  });

  it("speaks Arabic right to left without mirroring the art", () => {
    const { container } = render(<Mar3y mood="waiting" size={128} language="ar" />);
    expect(container.querySelector(".cc-companion")?.getAttribute("dir")).toBe("rtl");
    expect(screen.getByRole("button", { name: /^مرعي/ })).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("reduced motion", () => {
  it("shows one still frame of a treat, then rest, with no frame loop or idle timers", () => {
    reduceMotion(true);
    vi.useFakeTimers();
    const frames = vi.spyOn(window, "requestAnimationFrame");
    const { container } = render(<Mar3y mood="idle" size={128} language="en" />);
    const rest = art(container);
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Bring Mar3y something" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Give him a box" }));
    expect(art(container)).not.toBe(rest);
    expect(container.querySelector(".cc-hearts")).toBeNull();
    act(() => void vi.advanceTimersByTime(5000));
    expect(art(container)).toBe(rest);
    expect(frames).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("cleaning up", () => {
  beforeEach(() => {
    reduceMotion(false);
    vi.useFakeTimers();
  });

  it("leaves no timers, frames or listeners behind", () => {
    const added = vi.spyOn(window, "addEventListener");
    const removed = vi.spyOn(window, "removeEventListener");
    const onDocument = vi.spyOn(document, "addEventListener");
    const offDocument = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(
      <StrictMode>
        <Mar3y mood="idle" size={128} language="en" />
      </StrictMode>,
    );
    fireEvent.pointerMove(window, { clientX: 10, clientY: 10 });
    fireEvent.click(screen.getByRole("button", { name: /^Mar3y/ }));
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    // Opening the menu makes jsdom queue timers of its own for focus, so it comes after the count.
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    const again = render(<Mar3y mood="idle" size={128} language="en" />);
    fireEvent.click(screen.getByRole("button", { name: "Bring Mar3y something" }));
    again.unmount();
    const moves = (spy: typeof added) => spy.mock.calls.filter(([type]) => type === "pointermove").length;
    expect(moves(added)).toBeGreaterThan(0);
    expect(moves(removed)).toBe(moves(added));
    for (const type of ["visibilitychange", "pointerdown"]) {
      const count = (spy: typeof onDocument) => spy.mock.calls.filter(([name]) => name === type).length;
      expect(count(offDocument)).toBeGreaterThanOrEqual(count(onDocument));
    }
  });

  it("stops everything while the window is hidden", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { container } = render(<Mar3y mood="idle" size={128} language="en" />);
    expect(vi.getTimerCount()).toBe(1);
    hidden.mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector("[data-paused]")).toBeTruthy();
    expect(art(container)).not.toBe("");
  });
});

describe("the player", () => {
  it("runs frames only while a gesture plays, and a mood change does not cut a treat short", () => {
    vi.useFakeTimers();
    const frames = vi.spyOn(window, "requestAnimationFrame");
    const poses: Pose[] = [];
    const player = createPlayer((pose) => poses.push(pose), () => 0);
    player.update({ mood: "idle", still: false, active: true });
    vi.advanceTimersByTime(1000);
    expect(frames).not.toHaveBeenCalled();
    player.play("cup");
    vi.advanceTimersByTime(1000);
    player.update({ mood: "waiting", still: false, active: true });
    expect(poses.at(-1)?.treat?.id).toBe("cup");
    vi.advanceTimersByTime(3300);
    expect(poses.at(-1)?.treat).toBeNull();
    player.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
