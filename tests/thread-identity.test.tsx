// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { CompactViewportOverrideProvider } from "../components/ui/hooks/use-compact-viewport";
import { bot, thread } from "./fixtures";

const app = await loadPluginApp(() => import("../app"));
const Identity = app.threadHeaderRows[0]!.component;
const publicBot = { id: bot.id, name: bot.name, role: bot.role, avatar: bot.avatar };
afterEach(cleanup);

it("shows the bound bot, Tobias initial, scoped details and status without write actions", async () => {
  const slot = renderSlot(app.threadHeaderRows[0]!, { threadId: "one", projectId: "project", environment: null }, {
    sidebarThreads: { threads: [thread("one", 1, { hasPendingInteraction: true })] },
    rpc: { conversation_identities: () => [{ threadId: "one", bot: publicBot }] },
  });
  const trigger = await slot.findByRole("button", { name: "Účastníci: Tobias a Test bot" });
  expect(trigger.querySelector('.bot-user-avatar')?.textContent).toBe("T");
  expect(slot.getByRole("img", { name: "Waiting for input" })).toBeTruthy();
  fireEvent.click(trigger);
  expect(await slot.findByText("Tobias")).toBeTruthy();
  expect(document.querySelector('.bot-identity-popover')?.hasAttribute('data-bb-plugin-root')).toBe(true);
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(slot.inspection.rpcCalls.every(call => call.method === "conversation_identities")).toBe(true);
});

it("does not leak the previous pane identity and ignores late results", async () => {
  let resolveFirst!: (value: unknown) => void;
  function Host() {
    const [id, setId] = useState("one");
    return <><button onClick={() => setId("two")}>Switch</button><CompactViewportOverrideProvider isCompactViewport><Identity threadId={id} projectId="project" environment={null} /></CompactViewportOverrideProvider></>;
  }
  const slot = renderSlot({ component: Host }, {}, { rpc: {
    conversation_identities: (input) => (input as { threadIds: string[] }).threadIds[0] === "one"
      ? new Promise(resolve => { resolveFirst = resolve; }) : [{ threadId: "two", bot: null }],
  } });
  fireEvent.click(slot.getByText("Switch"));
  await slot.findByRole("button", { name: "Účastníci: Tobias a Agent" });
  resolveFirst([{ threadId: "one", bot: publicBot }]);
  await waitFor(() => expect(slot.queryByRole("button", { name: /Test bot/ })).toBeNull());
  expect(slot.container.querySelector('.bot-thread-name')).toBeNull();
});

it("reports failed lookup instead of claiming the thread is generic", async () => {
  const slot = renderSlot(app.threadHeaderRows[0]!, { threadId: "one", projectId: "project", environment: null }, {
    rpc: { conversation_identities: () => { throw Error("Unavailable"); } },
  });
  await slot.findByRole("button", { name: "Účastníci: Tobias a Identita nedostupná" });
  expect(slot.queryByRole("button", { name: "Účastníci: Tobias a Agent" })).toBeNull();
});
