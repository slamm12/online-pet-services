import { PLAIN, type Colors } from "./theme";

type Set = Omit<Colors, "theme">;
const set = (button_color: string, button_text: string, page_color: string, text_color: string, accent_color: string): Set => ({ button_color, button_text, page_color, text_color, accent_color });
/** Colors that go well together. tests/themes.test.ts checks that all of them are easy to read. */
export const THEMES: [string, [string, Set][]][] = [
  ["Light", [
    ["Black and white", PLAIN],
    ["Honey", set("#8a5a00", "#ffffff", "#fffaf0", "#33260d", "#f2b705")],
    ["Forest", set("#1f6b45", "#ffffff", "#f6faf6", "#16281e", "#a8d5ba")],
    ["Ocean", set("#0f5c8c", "#ffffff", "#f5fafd", "#12283a", "#7cc4e8")],
    ["Berry", set("#a12a5e", "#ffffff", "#fff7fa", "#38131f", "#f4a6c0")],
    ["Lavender", set("#5b3fa0", "#ffffff", "#faf8ff", "#241a3d", "#c3b1f0")],
    ["Peach", set("#b04a2a", "#ffffff", "#fff8f4", "#3a1d12", "#ffb394")],
    ["Stone", set("#3f4a56", "#ffffff", "#f7f8f9", "#1f262d", "#b4c0cc")],
  ]],
  ["Colorful", [
    ["Sunshine", set("#3d2f00", "#ffffff", "#ffe27a", "#2e2400", "#e08a00")],
    ["Bubblegum", set("#9c1f56", "#ffffff", "#ffd0e1", "#3d0f23", "#e85a93")],
    ["Sky", set("#0b4f7d", "#ffffff", "#c5e6ff", "#0c2a40", "#2f9be0")],
    ["Pistachio", set("#2f5a1c", "#ffffff", "#d8efc6", "#1b3010", "#79b352")],
    ["Tangerine", set("#8f3a06", "#ffffff", "#ffd7b5", "#3d1a05", "#f07f2e")],
    ["Lilac", set("#4d3391", "#ffffff", "#ded3ff", "#221544", "#8f6fe0")],
  ]],
  ["Dark", [
    ["Night", set("#ffd166", "#1c1c1c", "#1d2430", "#f2f4f7", "#ffd166")],
    ["Deep sea", set("#7fd8e8", "#0b2530", "#0f2f3d", "#eaf6f9", "#7fd8e8")],
    ["Pine", set("#b9e4a8", "#12261a", "#17331f", "#eef7ef", "#b9e4a8")],
    ["Plum", set("#f6b3d1", "#33122a", "#3a1a35", "#fbeef6", "#f6b3d1")],
    ["Cocoa", set("#f3c98b", "#2e1b10", "#3a2519", "#faf1e8", "#f3c98b")],
    ["Charcoal", set("#ffffff", "#1a1a1a", "#1f1f1f", "#f5f5f5", "#9a9a9a")],
  ]],
];
/** The name of the theme these colors come from, if nobody changed them. */
export const themeName = (data: Colors) => THEMES.flatMap(([, list]) => list).find(([, colors]) => Object.entries(colors).every(([key, color]) => data[key as keyof Set] === color))?.[0];
