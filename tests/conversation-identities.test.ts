import { expect, it } from "vitest";
import { makeThreadResponse } from "@get-bb/plugin-sdk/testing";
import { backend } from "./backend-fixture";

it("returns only public identity using explicit then inherited bindings, never project or task membership", async () => {
  const f = await backend();
  try {
    const atlas = await f.create("Atlas");
    const nova = await f.create("Nova");
    for (const [id, parentThreadId] of [["root", null], ["helper", "root"], ["fork", "helper"], ["generic", null], ["cycle-a", "cycle-b"], ["cycle-b", "cycle-a"]] as const) {
      f.threads.set(id, makeThreadResponse({ id, projectId: "project", parentThreadId }));
    }
    f.store.bind("root", atlas.id);
    f.store.bind("helper", nova.id);
    const before = f.store.bindings();
    const result = await f.harness.behavior.callRpc("conversation_identities", { threadIds: ["root", "helper", "fork", "generic", "cycle-a", "root"] });
    expect(result).toEqual([
      { threadId: "root", bot: { id: atlas.id, name: "Atlas", role: atlas.role, avatar: atlas.avatar } },
      { threadId: "helper", bot: { id: nova.id, name: "Nova", role: nova.role, avatar: nova.avatar } },
      { threadId: "fork", bot: { id: nova.id, name: "Nova", role: nova.role, avatar: nova.avatar } },
      { threadId: "generic", bot: null },
      { threadId: "cycle-a", bot: null },
    ]);
    expect(f.store.bindings()).toEqual(before);
    expect(JSON.stringify(result)).not.toMatch(/soul|memory|settings|You are/);
    await expect(f.harness.behavior.callRpc("conversation_identities", { threadIds: Array(101).fill("root") })).rejects.toThrow();
    await expect(f.harness.behavior.callRpc("conversation_identities", { threadIds: ["missing"] })).rejects.toThrow("Thread missing");
  } finally { await f.harness.lifecycle.dispose(); }
});
