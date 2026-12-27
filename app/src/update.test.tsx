import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS } from "./prefs";
import { UiContext, type Ui } from "./ui/context";
import { UpdateNote, UpdateSettings } from "./ui/Update";
import { useUpdate } from "./useUpdate";

const bridge = vi.hoisted(() => ({
  appVersion: vi.fn(async () => "0.0.1"),
  checkUpdate: vi.fn(),
  installUpdate: vi.fn(),
}));
vi.mock("./bridge", () => bridge);

const DAY = 24 * 60 * 60_000;
const NEW = { version: "0.0.2", notes: "Faster start" };
const change = vi.fn();
const settle = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const press = async (name: string) => { fireEvent.click(screen.getByRole("button", { name })); await settle(); };

function Both({ automatic }: { readonly automatic: boolean }) {
  const updates = useUpdate(automatic);
  return <><div data-testid="note"><UpdateNote updates={updates} /></div><UpdateSettings updates={updates} /></>;
}
const start = async (automatic = true) => {
  const ui: Ui = { prefs: DEFAULT_PREFS, change, dark: true, t: (en) => en };
  render(<UiContext value={ui}><Both automatic={automatic} /></UiContext>);
  await settle();
};
const note = () => screen.getByTestId("note").textContent;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  bridge.checkUpdate.mockReset().mockResolvedValue(null);
  bridge.installUpdate.mockReset().mockResolvedValue(undefined);
  change.mockReset();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("updates", () => {
  it("looks shortly after the start and once a day, and never installs by itself", async () => {
    bridge.checkUpdate.mockResolvedValue(NEW);
    await start();
    expect(bridge.checkUpdate).not.toHaveBeenCalled();
    await settle(20_000);
    expect(bridge.checkUpdate).toHaveBeenCalledTimes(1);
    expect(note()).toContain("Lamma 0.0.2 is ready");
    expect(note()).toContain("Faster start");
    await settle(DAY);
    expect(bridge.checkUpdate).toHaveBeenCalledTimes(2);
    expect(bridge.installUpdate).not.toHaveBeenCalled();
  });

  it("stays silent when switched off, but still looks when asked", async () => {
    await start(false);
    await settle(DAY * 2);
    expect(bridge.checkUpdate).not.toHaveBeenCalled();
    await press("Check for updates");
    expect(screen.getByText("This is the newest version.")).toBeTruthy();
  });

  it("reports a failed check only to someone who asked", async () => {
    bridge.checkUpdate.mockRejectedValue("offline");
    await start();
    await settle(20_000);
    expect(screen.queryByText(/Could not check/)).toBeNull();
    await press("Check for updates");
    expect(screen.getByText(/Could not check/)).toBeTruthy();
  });

  it("leaves Home alone after Later, but keeps the offer in Settings", async () => {
    bridge.checkUpdate.mockResolvedValue(NEW);
    await start();
    await settle(20_000);
    await press("Later");
    expect(note()).toBe("");
    expect(screen.getByRole("button", { name: "Update and restart" })).toBeTruthy();
  });

  it("installs the version that was shown, and says so when that fails", async () => {
    bridge.checkUpdate.mockResolvedValue(NEW);
    bridge.installUpdate.mockRejectedValue("bad signature");
    await start(false);
    await press("Check for updates");
    fireEvent.click(screen.getAllByRole("button", { name: "Update and restart" })[0]!);
    expect(screen.getAllByRole("button", { name: "Downloading…" })).toHaveLength(2);
    await settle();
    expect(bridge.installUpdate).toHaveBeenCalledWith("0.0.2");
    expect(note()).toContain("did not install");
  });

  it("offers the newest one after the shown one was replaced", async () => {
    bridge.checkUpdate.mockResolvedValueOnce(NEW).mockResolvedValue({ version: "0.0.3", notes: "" });
    bridge.installUpdate.mockRejectedValueOnce("no longer offered");
    await start(false);
    await press("Check for updates");
    fireEvent.click(screen.getAllByRole("button", { name: "Update and restart" })[0]!);
    await settle();
    expect(note()).toContain("Lamma 0.0.3 is ready");
    fireEvent.click(screen.getAllByRole("button", { name: "Update and restart" })[0]!);
    await settle();
    expect(bridge.installUpdate).toHaveBeenLastCalledWith("0.0.3");
  });

  it("can be switched off", async () => {
    await start();
    fireEvent.click(screen.getByRole("checkbox", { name: /Look for updates by itself/ }));
    expect(change).toHaveBeenCalledWith({ autoUpdate: false });
  });
});
