import { expect, it, vi } from "vitest";

// Simulates a skills section whose own budget accounting went wrong: the final clamp must still hold.
vi.mock("../lib/required-skills", () => ({ requiredSkillsInstructions: () => "x".repeat(40000) }));
import { botInstructions } from "../lib/bot-instructions";

it("hard-clamps the instructions to the 32768 SDK cap regardless of the parts", () => {
  const bot = { id: "bot_1", name: "n", role: "r", soul: "s", memory: "m", settings: {} } as never;
  expect(botInstructions(bot).length).toBe(32768);
});
