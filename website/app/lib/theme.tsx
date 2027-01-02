/** The shop's colors. Buttons use them on every page of the shop, the page background and words only on pages customers see. */
export type Colors = { button_color: string; button_text: string; page_color: string; text_color: string; accent_color?: string; theme?: Look };
/** How lines and letters look. An empty border color follows the page's own colors. */
export type Look = { border_color: string; border_size: string; font: string };
export const BORDERS = { none: ["None", "0px"], thin: ["Thin", "1px"], medium: ["Medium", "2px"], thick: ["Thick", "3px"] } as const;
const ARIAL = "Arial,Helvetica,sans-serif";
export const FONTS = {
  standard: ["Standard", ARIAL], modern: ["Modern", `Lexend,${ARIAL}`], friendly: ["Friendly", `Nunito,${ARIAL}`], rounded: ["Rounded", `Quicksand,${ARIAL}`], classic: ["Classic", "Bitter,Georgia,serif"], playful: ["Playful", `"Baloo 2",${ARIAL}`],
} as const;
const has = <T extends object>(list: T, key: unknown): key is keyof T & string => typeof key === "string" && Object.hasOwn(list, key);
/** Keeps only choices that exist. Anything else becomes the usual look. */
export function lookOf(value: unknown): Look {
  const { border_color, border_size, font } = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const color = String(border_color ?? "").toLowerCase();
  return { border_color: isColor(color) ? color : "", border_size: has(BORDERS, border_size) ? border_size : "medium", font: has(FONTS, font) ? font : "standard" };
}
/** The thickness and letters of a look, as the browser wants them. */
export const sizeOf = (look: Look) => BORDERS[look.border_size as keyof typeof BORDERS][1];
export const fontOf = (look: Look) => FONTS[look.font as keyof typeof FONTS][1];
export const PLAIN: Colors = { button_color: "#111111", button_text: "#ffffff", page_color: "#ffffff", text_color: "#111111", accent_color: "" };
export const isColor = (value: string) => /^#[0-9a-f]{6}$/.test(value);

function light(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** How easy one color is to read on another. 4.5 or more is easy. */
export function contrast(one: string, two: string) {
  const [dark, bright] = [light(one), light(two)].sort((a, b) => a - b);
  return (bright + 0.05) / (dark + 0.05);
}
/** Black or white, whichever is easier to read on this color. */
export const wordsOn = (color: string) => (contrast("#111111", color) >= contrast("#ffffff", color) ? "#111111" : "#ffffff");
/** The color a shop chose for words, or black or white when that is too hard to read there. */
export const readable = (words: string, behind: string) => (contrast(words, behind) < 4.5 ? wordsOn(behind) : words);
const nameOf = (color: string) => (color === "#ffffff" ? "white" : "black");
/** Colors that go well together. Every pair of words and background is easy to read. */
export const SETS: [string, Colors][] = [
  ["Black and white", PLAIN],
  ["Honey", { button_color: "#8a5a00", button_text: "#ffffff", page_color: "#fffaf0", text_color: "#33260d", accent_color: "#f2b705" }],
  ["Forest", { button_color: "#1f6b45", button_text: "#ffffff", page_color: "#f6faf6", text_color: "#16281e", accent_color: "#a8d5ba" }],
  ["Ocean", { button_color: "#0f5c8c", button_text: "#ffffff", page_color: "#f5fafd", text_color: "#12283a", accent_color: "#7cc4e8" }],
  ["Berry", { button_color: "#a12a5e", button_text: "#ffffff", page_color: "#fff7fa", text_color: "#38131f", accent_color: "#f4a6c0" }],
  ["Night", { button_color: "#ffd166", button_text: "#1c1c1c", page_color: "#1d2430", text_color: "#f2f4f7", accent_color: "#ffd166" }],
];
/** The accent color as a very light tint of the page, for behind words. */
export const tint = (accent: string, page: string) => `color-mix(in srgb,${accent} 12%,${page})`;
export const colorWarning = ({ button_color, button_text, page_color, text_color, accent_color, theme }: Colors) => [
  contrast(text_color, page_color) < 4.5 && `The page words are hard to read on that background, so your booking page shows them in ${nameOf(wordsOn(page_color))}.`,
  contrast(button_text, button_color) < 4.5 && `The button words are hard to read on that color, so we show them in ${nameOf(wordsOn(button_color))}.`,
  contrast(button_color, page_color) < 1.3 && "The buttons blend into the page background.",
  accent_color && contrast(accent_color, page_color) < 1.15 && "The accent color is hard to see on that background.",
  theme?.border_color && contrast(theme.border_color, page_color) < 1.15 && "The borders are hard to see on that background.",
].filter(Boolean).join(" ");

export function Theme({ colors, shopPage }: { colors: Colors | null | undefined; shopPage?: boolean }) {
  if (!colors || ![colors.button_color, colors.button_text, colors.page_color, colors.text_color].every(isColor)) return null;
  const [ink, bg] = shopPage ? [readable(colors.text_color, colors.page_color), colors.page_color] : [PLAIN.text_color, PLAIN.page_color];
  const mix = (share: number) => `color-mix(in srgb,${ink} ${share}%,${bg})`;
  const accent = shopPage && isColor(colors.accent_color ?? "") ? colors.accent_color! : null;
  const look = shopPage ? lookOf(colors.theme) : null;
  const edge = look?.border_color;
  const names = {
    ...(accent && { accent, "on-accent": wordsOn(accent), tint: tint(accent, bg) }),
    brand: colors.button_color, "on-brand": readable(colors.button_text, colors.button_color), bg, ink, soft: mix(6), muted: mix(78),
    // Lines are softer than the words, so they stay quiet on every background.
    line: edge || mix(32), hair: edge ? `color-mix(in srgb,${edge} 55%,${bg})` : mix(14), box: edge || mix(55),
    ...(look && { bw: sizeOf(look), font: fontOf(look) }),
    // Without borders, a light background shows where the quiet buttons are.
    ...(look?.border_size === "none" && { plain: mix(9) }),
    warn: contrast("#a11212", bg) < 4.5 ? ink : "#a11212",
  };
  return <style dangerouslySetInnerHTML={{ __html: `:root{${Object.entries(names).map(([name, value]) => `--${name}:${value}`).join(";")}}` }} />;
}
