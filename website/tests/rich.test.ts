import { expect, test } from "vitest";
import { readRich, writeRich } from "../app/lib/rich";

test("text with bold, italic and lists stays the same after reading and writing", () => {
  for (const text of ["", "A calm salon.", "We take **one pet** at a time.\n\n- __Bath__\n- **__Full__****groom**\n\nSee you!", "2 * 3 and a_b and 5 - 2", "**a** b **c**"])
    expect(writeRich(readRich(text))).toBe(text);
});
test("marks go around words, and neighbours with the same look become one", () => {
  const run = (text: string, bold = false, italic = false) => ({ text, bold, italic });
  expect(writeRich([{ item: false, runs: [run("We "), run("love ", true), run("pets ", true), run("much"), run(" ", true)] }])).toBe("We **love pets** much");
});
