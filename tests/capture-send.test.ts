import { expect, it, vi } from "vitest";
import { makeThreadResponse, makeQueueEntry } from "@get-bb/plugin-sdk/testing";
import { backend } from "./backend-fixture";

it("capture sends raw user text to the first visible ordered root, with native queueing and no identity changes", async () => {
  const host = await backend();
  try {
    const bot = await host.create("Sokrates");
    const send = vi.fn(async () => ({ ok: true as const, delivery: "queued" as const, queuedMessage: makeQueueEntry({ id: "captured" }) }));
    host.harness.inspection.sdk.stub("threads.send", send);
    expect(await host.harness.behavior.callRpc("capture_send", { botId: bot.id, text: "No conversation yet" })).toEqual({ threadId: null, delivery: null });
    expect(send).not.toHaveBeenCalled();
    for (const id of ["older", "newer"]) { host.threads.set(id, makeThreadResponse({ id, createdAt: id === "older" ? 1 : 2 })); host.store.bind(id, bot.id); }
    host.store.save({ ...host.store.require(bot.id), threadOrder: ["older", "newer"] });
    const bindings = host.store.bindings();
    expect(await host.harness.behavior.callRpc("capture_send", { botId: bot.id, text: "Mám nápad…" })).toEqual({ threadId: "older", delivery: "queued" });
    expect(send).toHaveBeenCalledWith({ threadId: "older", mode: "queue-if-active", input: [{ type: "text", text: "Mám nápad…", mentions: [] }] });
    expect(host.store.bindings()).toEqual(bindings);
    await expect(host.harness.behavior.callRpc("capture_send", { botId: "missing", text: "Hi" })).rejects.toThrow();
    await expect(host.harness.behavior.callRpc("capture_send", { botId: bot.id, text: " " })).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(1);
    host.threads.set("older", makeThreadResponse({ id: "older", archivedAt: 1 }));
    expect(await host.harness.behavior.callRpc("capture_send", { botId: bot.id, text: "Next active" })).toEqual({ threadId: "newer", delivery: "queued" });
    expect(host.harness.inspection.sdk.callsTo("threads.spawn")).toHaveLength(0);
  } finally { await host.harness.lifecycle.dispose(); }
});
