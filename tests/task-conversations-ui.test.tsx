// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { bot, personalProjectId, thread } from "./fixtures";

const app = await loadPluginApp(() => import("../app"));
afterEach(cleanup);

it("shows/counts/navigates only standalone chats, even when a task chat is selected and ordered first", async () => {
  const rows = [thread("standalone", 100), thread("task", 300, { isUnread: true, indicator: "runtime" }), thread("task-child", 400, { parentThreadId: "task", indicator: "runtime" })];
  const slot = renderSlot(app.threadLists[0]!, {
    activeThreadId: "task", activeProjectId: "project", isCompactViewport: false, onNavigate() {}, searchQuery: "", Original: () => null,
  }, {
    sidebarThreads: { projects: [], threads: rows },
    rpc: { bots_list: () => ({ bots: [{ ...bot, threadOrder: ["task", "standalone"] }], hosts: [], sections: [], projects: [], warnings: [], personalProjectId,
      threadBindings: ["task", "standalone"].map(threadId => ({ threadId, botId: bot.id })), taskThreadIds: ["task"] }) },
  });
  await waitFor(() => expect(slot.queryByText("Loading bots…")).toBeNull());
  const group = slot.getByText(bot.name).closest<HTMLElement>(".project-group")!;
  expect(group.querySelector('[aria-current="page"]')).toBeNull();
  fireEvent.click(slot.getByRole("button", { name: /^Expand conversations for / }));
  expect(within(group).getByText("Conversation standalone")).toBeTruthy();
  for (const id of ["task", "task-child"]) expect(slot.container.querySelector(`[data-sidebar-thread-id="${id}"]`)).toBeNull();
  expect(group.querySelectorAll('[data-sidebar-thread-id]')).toHaveLength(1);
  fireEvent.click(slot.getByRole("button", { name: /^Test bot/ }));
  expect(slot.inspection.sidebarActionCalls).toContainEqual({ method: "open", threadId: "standalone" });
  expect(slot.inspection.rpcCalls.some(call => call.method !== "bots_list")).toBe(false);
});
