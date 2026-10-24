// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { bot, thread, personalProjectId } from "./fixtures";
const app = await loadPluginApp(() => import("../app"));
afterEach(() => { cleanup(); localStorage.clear(); });
async function mount(chiefName = "Chief", socratesName = "Sokrates", tutorName = "Tutor") {
  const bots = [{ ...bot, id: "socrates", name: socratesName, sectionId: "helpers" }, { ...bot, id: "tutor", name: tutorName, sectionId: "helpers" }, { ...bot, id: "reviewer", name: "Reviewer", sectionId: "helpers" }, { ...bot, id: "chief", name: chiefName, mainThreadId: "chief-chat" }];
  const slot = renderSlot(app.threadLists[0]!, { activeThreadId: "socrates-chat", activeProjectId: personalProjectId, isCompactViewport: false, onNavigate: vi.fn(), searchQuery: "", Original: () => null }, {
    sidebarThreads: { projects: [], threads: [thread("chief-chat", 1), thread("socrates-chat", 2), thread("tutor-chat", 3)] },
    rpc: { bots_list: () => ({ bots, sections: [{ id: "helpers", name: "Helpers", order: 0 }], projects: [], hosts: [], warnings: [], personalProjectId, threadBindings: [{ botId: "chief", threadId: "chief-chat" }, { botId: "socrates", threadId: "socrates-chat" }, { botId: "tutor", threadId: "tutor-chat" }] }) },
  });
  await slot.findByText(chiefName);
  return slot;
}
it("pins Chief, Sokrates, and Tutor, keeps other bots collapsed even when active, and preserves explicit sections", async () => {
  const slot = await mount();
  expect(slot.getByText("Sokrates")).toBeTruthy();
  expect(slot.getByText("Tutor")).toBeTruthy();
  expect(slot.queryByText("Reviewer")).toBeNull();
  expect(slot.container.querySelectorAll('.project-row')).toHaveLength(3);
  expect(Array.from(slot.container.querySelectorAll("[data-pinned-bot]")).map(row => row.getAttribute("data-pinned-bot"))).toEqual(["chief", "socrates", "tutor"]);
  const toggle = slot.getByRole("button", { name: /Ďalší boti/ });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(await slot.findByText("Reviewer")).toBeTruthy();
  expect(slot.getByText("Helpers")).toBeTruthy();
  expect(slot.container.querySelector('.project-row [data-bot-drop-first]')?.closest('[data-pinned-bot]')).toBeTruthy();
  fireEvent.click(toggle);
  expect(slot.queryByText("Reviewer")).toBeNull();
  expect(slot.inspection.rpcCalls.every(call => call.method === "bots_list")).toBe(true);
});
it("remembers the disclosure and stable Chief identity across a rename", async () => {
  const slot = await mount();
  fireEvent.click(slot.getByRole("button", { name: /Ďalší boti/ }));
  await waitFor(() => expect(localStorage.getItem("bots:pinned-chief")).toBe("chief"));
  cleanup();
  const next = await mount("Coordinator", "Philosopher");
  expect(next.container.querySelector('[data-pinned-bot="chief"]')).toBeTruthy();
  expect(next.getByText("Philosopher")).toBeTruthy();
  expect(next.container.querySelector('[data-pinned-bot="socrates"]')).toBeTruthy();
  expect(next.container.querySelector('[data-pinned-bot="tutor"]')).toBeTruthy();
  expect(next.getByRole("button", { name: /Ďalší boti/ }).getAttribute("aria-expanded")).toBe("true");
});
it("keeps the normal full list when no pinned bot is configured", async () => {
  const slot = await mount("Another bot", "Another thinker", "Another teacher");
  expect(slot.getByText("Another thinker")).toBeTruthy();
  expect(slot.queryByRole("button", { name: /Ďalší boti/ })).toBeNull();
});
