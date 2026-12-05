import { expandBot } from "./select-helper";
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { archiveThreadActions, bot, personalProjectId, thread } from "./fixtures";

const app = await loadPluginApp(() => import("../app"));
afterEach(cleanup);
async function mount(personal: boolean) {
  const rows = [thread("main", 200), thread("root", 150), thread("child", 140, { parentThreadId: "root" }),
    thread("main-child", 1, { parentThreadId: "main" }), thread("old-leaf", 1, { title: null, titleFallback: "Older conversation" }),
    thread("archived", 500, { isArchived: true }), ...Array.from({ length: 9 }, (_, i) => thread(`recent-${i}`, 100 - i)),
  ].map(row => ({ ...row, projectId: personal ? personalProjectId : "project" }));
  const onNavigate = vi.fn();
  const { archived, threadActions } = archiveThreadActions();
  const slot = renderSlot(app.threadLists[0]!, { activeThreadId: "root", activeProjectId: rows[0]!.projectId, isCompactViewport: false, onNavigate, searchQuery: "" }, {
    settings: { showChats: true },
    threadActions,
    sidebarThreads: { projects: [{ id: rows[0]!.projectId, name: "Project", isPersonal: personal, href: "#", settingsHref: "#" }], threads: rows },
    rpc: { bots_list: () => ({ bots: personal ? [] : [bot], personalProjectId, hosts: [], sections: [], projects: [], warnings: [], threadBindings: personal ? [] : rows.filter(row => !row.parentThreadId).map(row => ({ threadId: row.id, botId: bot.id })) }) },
  });
  if (!personal) await expandBot(slot, "Test bot");
  await slot.findByText("Conversation root");
  return { slot, onNavigate, archived };
}

it.each([false, true])("archives the requested parent through BB without navigation or branch toggling (Chats=%s)", async (personal) => {
  const { slot, onNavigate, archived } = await mount(personal);
  const link = slot.container.querySelector('[data-sidebar-thread-id="root"]')!;
  const row = link.parentElement!;
  const archive = within(row).getByRole("button", { name: "Archive Conversation root" });
  expect(archive.closest("a")).toBeNull();
  // Chats rows have inline archive; bot rows have a complete checkbox with archive in the pop-down below it.
  const disclosure = within(row).getByRole("button", { name: "Expand children of Conversation root" });
  expect(row.lastElementChild).toBe(disclosure);
  if (personal) { expect(archive.previousElementSibling).toBe(link); expect(archive.nextElementSibling).toBe(disclosure); }
  else {
    const actions = disclosure.previousElementSibling!;
    expect(actions.classList.contains("conversation-actions")).toBe(true); expect(actions.previousElementSibling).toBe(link);
    expect(actions.firstElementChild?.getAttribute("data-complete-thread-id")).toBe("root");
    expect(archive.closest(".conversation-actions-menu")?.parentElement).toBe(actions);
  }
  fireEvent.click(archive, { ctrlKey: true });
  expect(archived).toEqual(["root"]);
  expect(slot.container.querySelector('[data-sidebar-thread-id="root"]')).toBeNull();
  expect(onNavigate).not.toHaveBeenCalled(); expect(slot.inspection.navigateCalls).toEqual([]);
  expect(slot.inspection.rpcCalls.map(call => call.method)).toEqual(["bots_list"]);
});

it.each([false, true])("gives each expanded child its own archive action (Chats=%s)", async (personal) => {
  const { slot, archived } = await mount(personal);
  fireEvent.click(slot.getByRole("button", { name: "Expand children of Conversation root" }));
  fireEvent.click(slot.getByRole("button", { name: "Archive Conversation child" }));
  expect(archived).toEqual(["child"]);
  expect(slot.queryByText("Conversation child")).toBeNull();
  expect(slot.queryByRole("button", { name: /children of Conversation root/ })).toBeNull();
});

it.each([false, true])("supports archiving overflow rows without opening a conversation (Chats=%s)", async (personal) => {
  const { slot, onNavigate, archived } = await mount(personal);
  if (personal) expect(slot.queryByRole("button", { name: "Archive Older conversation" })).toBeNull();
  if (personal) fireEvent.click(slot.getByRole("button", { name: /^\d+ Other$/ }));
  const archive = slot.getByRole("button", { name: "Archive Older conversation" });
  expect(archive.getAttribute("data-archive-thread-id")).toBe("old-leaf");
  fireEvent.keyDown(archive, { key: "Enter" }); fireEvent.click(archive, { detail: 0 });
  expect(archived).toEqual(["old-leaf"]);
  expect(onNavigate).not.toHaveBeenCalled();
});

it("archives a main child, never the bot identity or main pointer", async () => {
  const { slot, archived } = await mount(false);
  expect(slot.container.querySelector(".project-row .conversation-archive")).toBeNull();
  expect(slot.queryByRole("button", { name: "Archive Conversation archived" })).toBeNull();
  fireEvent.click(slot.getByRole("button", { name: "Expand children of Conversation main" }));
  fireEvent.click(slot.getByRole("button", { name: "Archive Conversation main-child" }));
  expect(archived).toEqual(["main-child"]);
  expect(slot.inspection.rpcCalls.map(call => call.method)).toEqual(["bots_list"]);
});

it("shows the rows again when the native archive never lands (cancelled confirmation or failure)", async () => {
  const { slot, archived } = await mount(false);
  vi.useFakeTimers();
  try {
    fireEvent.click(slot.getByRole("button", { name: "Archive Conversation root" }));
    expect(archived).toEqual(["root"]);
    expect(slot.container.querySelector('[data-sidebar-thread-id="root"]')).toBeNull();
    await act(async () => { vi.advanceTimersByTime(8_000); });
    expect(slot.container.querySelector('[data-sidebar-thread-id="root"]')).not.toBeNull();
  } finally { vi.useRealTimers(); }
});
