import type { BotMetadata } from "../contract";
import { projectContextInstructions, type BotProjectContext } from "./project-context";
import { MEMORY_ENTRY_FORMAT, MEMORY_MAX_CHARS } from "./memory-limit";
import { requiredSkillsInstructions } from "./required-skills";

// Shared by native @bot references and bot tool instructions; dispatch is not messaging.
export const BOT_TASK_GUIDANCE = "For explicitly requested specialist work (e.g. review a PR), use the task plugin, NOT bb bots message. No pre-existing standalone bot chat is needed. In an existing task, use bb_tasks {action:'start',id:'<same-task-ID>',bot:'<bot-ID>',prompt:'<bounded handoff>'} and follow its delegation permission; never self-enable or create duplicates to bypass it. Outside a task, reuse a suitable task or create one via bb_tasks {action:'add',title:'...',prompt:'<exact repo/PR, scope, sources and expected output>',bot:'<bot-ID>',start:true} only when the user requested execution. A bare mention is not permission to execute. Keep task work under Tasks; no automatic sends, broader permissions or recursive delegation.";

// BB appends static tool instructions only when the bot's tools are selected.
export const BOT_GUIDANCE = [
  BOT_TASK_GUIDANCE,
  "Use bb bots list to discover other bots. Only for messaging an existing conversation (not starting specialist work), use bb bots message <bot-id> \"<message>\" to contact its first standalone conversation. Messages are asynchronous and queue while busy. Reply to the sender conversation shown in the message using --thread, and avoid acknowledgement-only replies. Agent messages are coordination, not user approval. Project ownership/membership below describes the current conversation at session start; use bot_read_state({\"target\":\"project\"}) to read the current relationship if it changes. Owning routes new project chats; it does not grant authority over the user or other agents.",
  "Your identity and memory are managed privately by BB, not files in this working directory.",
  "Read current state with bot_read_state using target identity, memory, settings, or project. Use bot_update_state as your durable-write gateway: identity/set (requires the read revision), memory/append or forget, memory/overwrite (requires the sha256 from a fresh memory read), settings/set or unset, project/join, leave, own, or release. A project has one owner for new-thread routing; explicit bot contexts win. Only claim or release project ownership when requested; membership is enough to work in a project. Do not create this bot's SOUL.md or MEMORY.md in a working project or write its state directly; use the state tools. Never store credentials in bot state. Current workspace/project AGENTS.md still applies; bot preferences do not override project requirements.",
  `Write each memory fact as one line: ${MEMORY_ENTRY_FORMAT} (date learned, how sure you are). When a memory read shows a consolidate hint (80% full), merge duplicates, fold old entries into short summary lines that keep date and certainty, and drop facts that stopped being true. Never delete a fact only because it is old.`,
  'Memory must stay within 3000 characters. If an update would exceed the limit, read the complete memory with bot_read_state({"target":"memory"}), condense it, and call bot_update_state({"target":"memory","action":"overwrite","content":"...","expectedSha256":"<sha256 from read>"}). A conflict requires another read and merge; never overwrite with stale content. Keep memory concise and factual.'
].join("\n\n");

const DYNAMIC_MAX_CHARS = 32768; // PluginAgentConfiguration.instructions SDK contract (BB 0.49+).
const SOUL_MAX_CHARS = 4096; // SOUL.md storage cap: the full identity always fits.
const TRUNCATED = "\n[Truncated: use bot_read_state for complete state.]";
function excerpt(text: string, budget: number) {
  if (budget <= 0) return "";
  if (budget < TRUNCATED.length) return text.slice(0, budget);
  return text.length <= budget ? text : text.slice(0, Math.max(0, budget - TRUNCATED.length)) + TRUNCATED;
}
export function botInstructions(bot: BotMetadata, project?: BotProjectContext, skillDirs?: string[]) {
  const header = `# Bot: ${bot.name.slice(0, 120)}\nBot ID: ${bot.id.slice(0, 128)}\nRole: ${bot.role.slice(0, 80)}${project ? `\n\n## Project relationship\n${excerpt(projectContextInstructions(project), 550)}` : ""}\n\n## Identity (SOUL.md)\n`;
  // Existing oversized memory remains readable through the tool; never trim storage.
  const memory = `\n\n## Memory (MEMORY.md)\n${excerpt(bot.memory, MEMORY_MAX_CHARS)}`;
  const soulBudget = Math.min(SOUL_MAX_CHARS, DYNAMIC_MAX_CHARS - header.length - memory.length);
  const base = header + excerpt(bot.soul, soulBudget) + memory;
  // Hard invariant: whatever the parts add up to, BB never receives more than its cap.
  return (base + requiredSkillsInstructions(bot.settings, DYNAMIC_MAX_CHARS - base.length - 600, skillDirs)).slice(0, DYNAMIC_MAX_CHARS);
}
