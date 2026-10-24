import { afterEach, expect, it } from "vitest";
import { makeMessageDispatchHookContext, makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import { backend, PERSONAL_ID, request } from "./backend-fixture";
import { standaloneConversations } from "../lib/conversations";
import { listBotConversations } from "../lib/bot-conversations";

const instances: Awaited<ReturnType<typeof backend>>[] = [];
afterEach(async () => { for (const host of instances.splice(0)) await host.harness.lifecycle.dispose(); });
async function setup() { const host = await backend(); instances.push(host); return host; }

it("excludes task roots, parent/fork descendants and native task threads, including missing ancestors", () => {
  const rows = [
    { id: "standalone" }, { id: "task" }, { id: "child", parentThreadId: "task" },
    { id: "fork", sourceThreadId: "child" }, { id: "native", originPluginId: "task-threads" },
    { id: "native-child", parentThreadId: "native" }, { id: "missing-parent", parentThreadId: "missing-task" },
    { id: "cycle-a", parentThreadId: "cycle-b" }, { id: "cycle-b", parentThreadId: "cycle-a" },
  ];
  expect(standaloneConversations(rows, ["task", "missing-task"]).map(row => row.id)).toEqual(["standalone", "cycle-a", "cycle-b"]);
});

it("binds task identity before dispatch, persists presentation scope, and preserves standalone main/defaults", async () => {
  const host = await setup(); const bot = await host.create();
  const task = await host.harness.behavior.callRpc("conversation_create", { botId: bot.id, taskId: "task-1", request: request(PERSONAL_ID) }) as { threadId: string };
  expect(host.initialConfigurations[0]?.instructions).toContain("You are Atlas.");
  expect(host.store.taskId(task.threadId)).toBe("task-1");
  expect(host.store.require(bot.id).mainThreadId).toBeNull();
  const standalone = await host.harness.behavior.callRpc("conversation_create", { botId: bot.id, request: request(PERSONAL_ID) }) as { threadId: string };
  expect(host.store.require(bot.id).mainThreadId).toBe(standalone.threadId);
  host.store.mutate(bot.id, value => ({ ...value, threadOrder: [task.threadId, standalone.threadId] }));
  await host.reload();
  const listing = await host.harness.behavior.callRpc("bots_list", null) as { taskThreadIds: string[]; threadBindings: unknown[] };
  expect(listing.taskThreadIds).toEqual([task.threadId]);
  expect(listing.threadBindings).toContainEqual({ botId: bot.id, threadId: task.threadId });
  const { roots } = await listBotConversations(host.bb, host.store.require(bot.id), async id => host.store.owner(id), host.store.taskThreadIds());
  expect(roots.map(row => row.id)).toEqual([standalone.threadId]);
  expect(host.store.owner(task.threadId)).toBe(bot.id);
  await expect(host.harness.behavior.callRpc("conversation_create", { botId: bot.id, taskId: "task-1", makeMain: true, request: request(PERSONAL_ID) })).rejects.toThrow(/standalone bot main/);
});

it("creates a task helper as a native child before dispatch without inheriting the lead bot identity", async () => {
  const host = await setup();
  const lead = await host.create("Lead");
  const reviewer = await host.create("Reviewer");
  const parent = await host.harness.behavior.callRpc("conversation_create", { botId: lead.id, taskId: "task-1", request: request(PERSONAL_ID) }) as { threadId: string };
  const child = await host.harness.behavior.callRpc("conversation_create", { botId: reviewer.id, taskId: "task-1", parentThreadId: parent.threadId, request: request(PERSONAL_ID) }) as { threadId: string };
  expect(host.harness.inspection.sdk.callsTo("threads.spawn")[1]![0]).toMatchObject({ parentThreadId: parent.threadId });
  expect(host.threads.get(child.threadId)?.parentThreadId).toBe(parent.threadId);
  expect(host.store.owner(child.threadId)).toBe(reviewer.id);
  expect(host.initialConfigurations[1]?.instructions).toContain("You are Reviewer.");
  expect(host.initialConfigurations[1]?.instructions).not.toContain("You are Lead.");
  expect(host.store.taskId(child.threadId)).toBe("task-1");
  expect(host.store.require(reviewer.id).mainThreadId).toBeNull();
});

it("recovers task scope from the pending start before first dispatch after a lost response", async () => {
  const host = await setup(); const bot = await host.create();
  const pending = makeThreadResponse({ id: "pending-task", projectId: PERSONAL_ID, originPluginId: host.bb.pluginId });
  host.harness.inspection.sdk.stub("threads.spawn", async () => { host.threads.set(pending.id, pending); throw new Error("Connection lost after creation"); });
  await expect(host.harness.behavior.callRpc("conversation_create", { botId: bot.id, taskId: "task-2", request: request(PERSONAL_ID) })).rejects.toThrow(/Connection lost/);
  const sent = host.harness.inspection.sdk.callsTo("threads.spawn")[0]![0] as { input: ReturnType<typeof request>["input"] };
  await host.reload();
  await host.harness.inspection.registrations.hooks["message.dispatch"]!(makeMessageDispatchHookContext({ thread: pending, input: { blocks: sent.input } }));
  expect(host.store.owner(pending.id)).toBe(bot.id);
  expect(host.store.taskId(pending.id)).toBe("task-2");
});

it("does not silently assign generic task workers to a project owner", async () => {
  const host = await setup(); const bot = await host.create();
  host.store.changeProjectRole(bot.id, "project", "own");
  const task = makeThreadResponse({ id: "generic-task", projectId: "project", originPluginId: "task-threads", status: "pending", createdAt: Date.now() + 10 });
  host.threads.set(task.id, task);
  await host.harness.behavior.emitThreadEvent("thread.created", { thread: task });
  await host.harness.inspection.registrations.hooks["message.dispatch"]!(makeMessageDispatchHookContext({ thread: task, input: { blocks: [] } }));
  expect(host.store.owner(task.id)).toBeNull();
  const ordinary = makeThreadResponse({ id: "ordinary", projectId: "project", status: "pending", createdAt: Date.now() + 10 });
  host.threads.set(ordinary.id, ordinary);
  await host.harness.behavior.emitThreadEvent("thread.created", { thread: ordinary });
  expect(host.store.owner(ordinary.id)).toBe(bot.id);
});

it("links an existing task chat without rewriting bot identity, state, main or history", async () => {
  const host = await setup(); const bot = await host.create();
  const old = await host.harness.behavior.callRpc("conversation_create", { botId: bot.id, request: request(PERSONAL_ID) }) as { threadId: string };
  const before = host.store.require(bot.id), history = host.threads.get(old.threadId);
  await host.harness.behavior.callRpc("conversation_link_task", { threadId: old.threadId, taskId: "task-legacy" });
  expect(host.store.require(bot.id)).toEqual(before);
  expect(host.threads.get(old.threadId)).toEqual(history);
  expect(host.store.owner(old.threadId)).toBe(bot.id);
  await expect(host.harness.behavior.callRpc("conversation_link_task", { threadId: old.threadId, taskId: "task-other" })).rejects.toThrow(/another task/);
});
