export const MEMORY_MAX_CHARS = 3000;
export const MEMORY_LIMIT_ERROR = 'MEMORY.md exceeds 3000 characters. Read it with bot_read_state({"target":"memory"}), condense it, then use bot_update_state({"target":"memory","action":"overwrite","content":"...","expectedSha256":"<sha256 from read>"}). The replacement must be at most 3000 characters.';
export function validateMemory(content: string) {
  if (content.length > MEMORY_MAX_CHARS) throw new Error(MEMORY_LIMIT_ERROR);
  return content;
}

/** Entry convention that lets old facts be merged safely: "- YYYY-MM-DD [certain|likely|unsure] fact". */
export const MEMORY_ENTRY_FORMAT = "- YYYY-MM-DD [certain|likely|unsure] fact";
const DATED = /^\d{4}-\d{2}-\d{2}\b/;
/** Shown with a memory read once it is 80% full, so the bot consolidates before an append fails. */
export function consolidationHint(facts: readonly string[], characters: number): string | undefined {
  if (characters < MEMORY_MAX_CHARS * 0.8) return undefined;
  const oldest = facts.filter((fact) => DATED.test(fact)).sort().slice(0, 5);
  return `Memory is ${characters}/${MEMORY_MAX_CHARS} characters. Consolidate now: merge duplicates and superseded facts, fold the oldest entries into short summary lines that keep their date and certainty, drop what is no longer true, then bot_update_state memory/overwrite with the sha256 from this read.${oldest.length ? ` Oldest dated entries: ${oldest.map((fact) => fact.slice(0, 60)).join(" | ")}` : ` Undated entries cannot be aged; add dates when rewriting (${MEMORY_ENTRY_FORMAT}).`}`;
}
