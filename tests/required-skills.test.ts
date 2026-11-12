import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { botInstructions } from "../lib/bot-instructions";
import { requiredSkillsInstructions } from "../lib/required-skills";

const dir = mkdtempSync(join(tmpdir(), "skills-"));
const skill = (slug: string, body: string) => { mkdirSync(join(dir, slug)); writeFileSync(join(dir, slug, "SKILL.md"), `---\nname: ${slug}\n---\n${body}`); };
skill("risky-change", "RISKY BODY"); skill("huge", "x".repeat(13000));

it("pre-loads required skills without frontmatter and flags missing or oversized ones", () => {
  const out = requiredSkillsInstructions({ requiredSkills: ["risky-change", "huge", "absent"] }, 20000, [dir]);
  expect(out).toContain("### Skill risky-change\nRISKY BODY"); expect(out).not.toContain("name: risky-change");
  expect(out).toContain("huge: NOT PRE-LOADED"); expect(out).toContain("absent: UNAVAILABLE");
});
it("ignores absent or malformed settings and path-like slugs", () => {
  for (const requiredSkills of [undefined, []]) expect(requiredSkillsInstructions({ requiredSkills }, 20000, [dir])).toBe("");
});
it("warns visibly when the setting is malformed", () => {
  for (const requiredSkills of [["../etc"], "risky-change", ["Bad Slug"]]) expect(requiredSkillsInstructions({ requiredSkills }, 20000, [dir])).toContain("setting is invalid");
});
it("never exceeds the instruction cap with many large or missing skills", () => {
  skill("a1", "x".repeat(11900)); skill("a2", "x".repeat(11900)); skill("a3", "x".repeat(12000));
  const requiredSkills = ["a1", "a2", "a3", ...Array.from({ length: 7 }, (_, i) => `missing-${i}`.padEnd(60, "z"))];
  const bot = { id: "i".repeat(128), name: "n".repeat(120), role: "r".repeat(80), soul: "s".repeat(4000), memory: "m".repeat(3000), settings: { requiredSkills } } as never;
  const out = botInstructions(bot, undefined, [dir]);
  expect(out.length).toBeLessThanOrEqual(32768);
  for (const slug of requiredSkills) expect(out).toContain(slug);
});
it("adds the section to the bot instructions inside the budget", () => {
  const bot = { id: "bot_x", name: "n", role: "r", soul: "s".repeat(4000), memory: "m".repeat(3000), settings: { requiredSkills: ["risky-change"] } } as never;
  const out = botInstructions(bot, undefined, [dir]);
  expect(out).toContain("RISKY BODY"); expect(out.length).toBeLessThanOrEqual(32768);
});
