import { expect, test } from "vitest";
import { colorWarning, contrast } from "../app/lib/theme";
import { THEMES, themeName } from "../app/lib/themes";

const all = THEMES.flatMap(([, list]) => list);
test("every ready-made theme is easy to read", () => {
  for (const [name, one] of all) {
    expect(contrast(one.text_color, one.page_color), `${name}: words`).toBeGreaterThan(7);
    expect(contrast(one.button_text, one.button_color), `${name}: button words`).toBeGreaterThan(4.5);
    expect(contrast(one.button_color, one.page_color), `${name}: button on the page`).toBeGreaterThan(4.5);
    expect(colorWarning(one), name).toBe("");
  }
});
test("themes have their own names and colors", () => {
  expect(new Set(all.map(([name]) => name)).size).toBe(all.length);
  for (const [name, one] of all) expect(themeName(one)).toBe(name);
  expect(themeName({ ...all[1][1], page_color: "#123456" })).toBeUndefined();
});
