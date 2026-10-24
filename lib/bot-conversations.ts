import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { BotMetadata } from "../contract";
import { conversationRoots, orderConversations } from "./conversation-order";
import { standaloneConversations } from "./conversations";

export async function listBotConversations(bb: BbPluginApi, bot: BotMetadata, resolveOwner: (id: string, persist: boolean) => Promise<string | null>, taskThreadIds: readonly string[] = []) {
  const threads: Awaited<ReturnType<typeof bb.sdk.threads.list>> = [];
  for (let offset = 0; ; offset += 100) {
    const page = await bb.sdk.threads.list({ archived: false, offset, limit: 100 });
    threads.push(...page);
    if (page.length < 100) break;
  }
  const rows: typeof threads = [];
  for (const row of standaloneConversations(threads, taskThreadIds)) {
    if (!row.archivedAt && !row.deletedAt && row.visibility !== "hidden" && await resolveOwner(row.id, false) === bot.id) rows.push(row);
  }
  const ordered = orderConversations(rows, bot.threadOrder);
  return { rows: ordered, roots: conversationRoots(ordered) };
}
