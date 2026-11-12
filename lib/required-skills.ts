import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

// A bot's settings.json may list `requiredSkills`: skill slugs whose full text BB puts into the
// bot's instructions, so loading them never depends on the model choosing to read the file.
export const requiredSkillsSchema = z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/)).max(10);
const SKILL_MAX_CHARS = 12000;
const defaultDirs = () => [join(homedir(), ".agents", "skills"), join(homedir(), ".pi", "agent", "skills")];

export function requiredSkillsInstructions(settings: Record<string, unknown>, budget: number, dirs = defaultDirs()) {
  const parsed = requiredSkillsSchema.safeParse(settings.requiredSkills);
  if (settings.requiredSkills === undefined) return "";
  if (!parsed.success) return "\n\n## Required skills\nThe requiredSkills setting is invalid (expect up to 10 lowercase slugs). No skill was pre-loaded: read the playbook's skills yourself and say so in your first line.";
  if (parsed.data.length === 0) return "";
  const blocks: string[] = [];
  let used = 0;
  for (const slug of new Set(parsed.data)) {
    let text: string | null = null;
    for (const dir of dirs) {
      try { text = readFileSync(join(dir, slug, "SKILL.md"), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim(); break; } catch { /* try next directory */ }
    }
    let block: string;
    if (text === null) block = `### Skill ${slug}: UNAVAILABLE\nThe file was not found on this machine. Say so in your first line instead of claiming it was loaded.`;
    else if (text.length > SKILL_MAX_CHARS || used + text.length + slug.length + 16 > budget) block = `### Skill ${slug}: NOT PRE-LOADED (too large)\nRead ${slug}/SKILL.md from the skills directory with the read tool before doing anything else.`;
    else { block = `### Skill ${slug}\n${text}`; used += block.length + 2; }
    if (text === null || block.startsWith(`### Skill ${slug}: NOT`)) { if (used + block.length + 2 > budget) block = `### Skill ${slug}: not loaded`; used += block.length + 2; }
    blocks.push(block);
  }
  return `\n\n## Required skills (pre-loaded by BB)\nThese skills are mandatory for this bot. Their full text is below, so they count as loaded and need not be read again. Follow them; never report one as "not read".\n\n${blocks.join("\n\n")}`;
}
