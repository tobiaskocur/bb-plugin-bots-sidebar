// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { bot, personalProjectId, thread } from "./fixtures";

const app = await loadPluginApp(() => import("../app"));
afterEach(cleanup);

async function mount(assigned: boolean, clearContext = vi.fn(async () => ({ ok: true as const }))) {
  const row = thread(assigned ? "bot" : "chat", 100, { projectId: assigned ? "project" : personalProjectId });
  const slot = renderSlot(app.threadLists[0]!, {
    activeThreadId: null,
    activeProjectId: row.projectId,
    isCompactViewport: false,
    onNavigate: vi.fn(),
    searchQuery: "",
  }, {
    settings: { showChats: true },
    sidebarThreads: {
      projects: [{ id: row.projectId, name: "Project", isPersonal: !assigned, href: "#", settingsHref: "#" }],
      threads: [row],
    },
    rpc: {
      bots_list: () => ({
        bots: [bot], personalProjectId, hosts: [], sections: [], projects: [], warnings: [],
        threadBindings: assigned ? [{ threadId: row.id, botId: bot.id }] : [],
      }),
      conversation_clear_context: clearContext,
    },
  });
  if (assigned) fireEvent.click(await slot.findByRole("button", { name: `Expand conversations for ${bot.name}` }));
  const title = row.title!;
  fireEvent.contextMenu(await slot.findByText(title));
  fireEvent.click(await slot.findByRole("menuitem", { name: "Reset context…" }));
  const dialog = await slot.findByRole("dialog", { name: "Reset conversation context?" });
  return { slot, dialog, row, clearContext };
}

it.each([true, false])("offers a confirmed reset for bot and unassigned conversations (assigned=%s)", async (assigned) => {
  const { slot, dialog, clearContext } = await mount(assigned);
  expect(dialog.textContent).toContain("Conversation history remains unchanged");
  fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(slot.queryByRole("dialog", { name: "Reset conversation context?" })).toBeNull();
  expect(clearContext).not.toHaveBeenCalled();
  expect(slot.inspection.rpcCalls.map((call) => call.method)).toEqual(["bots_list"]);
});

it("calls reset exactly once and cannot close while pending", async () => {
  let resolve!: (value: { ok: true }) => void;
  const clearContext = vi.fn(() => new Promise<{ ok: true }>((done) => { resolve = done; }));
  const { slot, dialog, row } = await mount(true, clearContext);
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset context" }));
  const pending = await within(dialog).findByRole("button", { name: "Resetting…" });
  expect((pending as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(pending);
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(slot.getByRole("dialog", { name: "Reset conversation context?" })).toBeTruthy();
  expect(clearContext).toHaveBeenCalledTimes(1);
  expect(slot.inspection.rpcCalls.filter((call) => call.method === "conversation_clear_context")).toEqual([
    { method: "conversation_clear_context", input: { threadId: row.id } },
  ]);
  await act(async () => { resolve({ ok: true }); });
  await waitFor(() => expect(slot.queryByRole("dialog", { name: "Reset conversation context?" })).toBeNull());
});

it("keeps errors readable and retries the same conversation", async () => {
  const clearContext = vi.fn()
    .mockRejectedValueOnce(new Error("Thread is currently busy"))
    .mockResolvedValueOnce({ ok: true as const });
  const { slot, dialog, row } = await mount(true, clearContext);
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset context" }));
  expect((await within(dialog).findByRole("alert")).textContent).toBe("Thread is currently busy");
  expect(slot.getByRole("dialog", { name: "Reset conversation context?" })).toBeTruthy();
  fireEvent.click(within(dialog).getByRole("button", { name: "Reset context" }));
  await waitFor(() => expect(slot.queryByRole("dialog", { name: "Reset conversation context?" })).toBeNull());
  expect(clearContext).toHaveBeenCalledTimes(2);
  expect(slot.inspection.rpcCalls.filter((call) => call.method === "conversation_clear_context")).toEqual([
    { method: "conversation_clear_context", input: { threadId: row.id } },
    { method: "conversation_clear_context", input: { threadId: row.id } },
  ]);
});
