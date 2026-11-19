// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { thread } from "./fixtures";

const app = await loadPluginApp(() => import("../app"));
afterEach(cleanup);

function mount(clearContext = vi.fn(async () => ({ ok: true as const }))) {
  const current = thread("current", 100);
  const registration = app.threadActions.find((action) => action.id === "conversation-context-reset")!;
  const overlay = app.appOverlays.find((entry) => entry.id === "conversation-context-reset")!;
  const slot = renderSlot(overlay, {}, {
    sidebarThreads: { threads: [current] },
    rpc: { conversation_clear_context: clearContext },
  });
  const action = registration.item({ thread: { id: current.id } as never, data: undefined, sdk: {} as never, navigate: {} as never, experimental_panel: {} as never })!;
  const open = () => act(() => { void action.run({} as never); });
  return { slot, current, clearContext, action, open };
}

it("registers Reset convo as a header thread action and cancels without resetting", async () => {
  expect(app.threadHeaderRows.map((row) => row.id)).toEqual(["conversation-identity"]);
  expect(app.threadActions.find((action) => action.id === "conversation-context-reset")?.placement).toBe("header");
  const { slot, current, clearContext, action, open } = mount();
  expect(action.label).toBe("Reset convo");
  open();
  const dialog = await slot.findByRole("dialog", { name: "Reset conversation context?" });
  expect(dialog.textContent).toContain(current.title);
  expect(dialog.textContent).toContain("Conversation history remains unchanged");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(slot.queryByRole("dialog", { name: "Reset conversation context?" })).toBeNull();
  expect(clearContext).not.toHaveBeenCalled();
});

it("resets the exact open conversation once and cannot close while pending", async () => {
  let resolve!: (value: { ok: true }) => void;
  const clearContext = vi.fn(() => new Promise<{ ok: true }>((done) => { resolve = done; }));
  const { slot, current, open } = mount(clearContext);
  open();
  const dialog = await slot.findByRole("dialog", { name: "Reset conversation context?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset context" }));
  const pending = await within(dialog).findByRole("button", { name: "Resetting…" });
  expect((pending as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(pending);
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(slot.getByRole("dialog", { name: "Reset conversation context?" })).toBeTruthy();
  expect(clearContext).toHaveBeenCalledTimes(1);
  expect(slot.inspection.rpcCalls).toEqual([
    { method: "conversation_clear_context", input: { threadId: current.id } },
  ]);
  await act(async () => { resolve({ ok: true }); });
  await waitFor(() => expect(slot.queryByRole("dialog", { name: "Reset conversation context?" })).toBeNull());
});

it("keeps reset errors readable and retries the same open conversation", async () => {
  const clearContext = vi.fn()
    .mockRejectedValueOnce(new Error("Thread is currently busy"))
    .mockResolvedValueOnce({ ok: true as const });
  const { slot, current, open } = mount(clearContext);
  open();
  const dialog = await slot.findByRole("dialog", { name: "Reset conversation context?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset context" }));
  expect((await within(dialog).findByRole("alert")).textContent).toBe("Thread is currently busy");
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset context" }));
  await waitFor(() => expect(slot.queryByRole("dialog", { name: "Reset conversation context?" })).toBeNull());
  expect(clearContext).toHaveBeenCalledTimes(2);
  expect(slot.inspection.rpcCalls).toEqual([
    { method: "conversation_clear_context", input: { threadId: current.id } },
    { method: "conversation_clear_context", input: { threadId: current.id } },
  ]);
});
