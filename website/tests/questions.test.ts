import { expect, test } from "vitest";
import { clean, problem, questionsOf, serviceAsks } from "../app/lib/settings";

const asked = { id: "q1", question: "Is your pet nervous?", type: "text" as const, required: false };
test("a shop from before has the weight and extras questions, and no vaccine question", () => {
  const list = questionsOf([{ id: "vax", question: "Vaccines?", type: "choice", options: ["Yes", "No"], required: true }, asked]);
  expect(list.map((one) => one.id)).toEqual(["size", "extras", "q1"]);
  expect(serviceAsks([])).toMatchObject({ size: "About how heavy is your pet?", extras: "Would you like any extras?" });
});
test("a shop can reword or turn off the weight question, and it stays that way after saving", () => {
  const saved = clean.form({ terms: "", tick: "", questions: [{ id: "size", question: "How big?", help: " A guess is fine. ", type: "size", required: true }, { id: "extras", question: "Extras?", type: "extras", hidden: true }, asked] });
  expect(problem.form(saved, { kg_big: 0, kg_max: null })).toBeFalsy();
  expect(serviceAsks(saved.questions)).toEqual({ size: "How big?", extras: null, sizeHelp: "A guess is fine.", extrasHelp: undefined });
  expect(questionsOf(saved.questions)).toHaveLength(3);
});
