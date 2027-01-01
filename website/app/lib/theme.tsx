/** The shop's colors. Buttons use them on every page of the shop, the page background and words only on pages customers see. */
export type Colors = { button_color: string; button_text: string; page_color: string; text_color: string };
export const PLAIN: Colors = { button_color: "#111111", button_text: "#ffffff", page_color: "#ffffff", text_color: "#111111" };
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
export const colorWarning = ({ button_color, button_text, page_color, text_color }: Colors) => [
  contrast(text_color, page_color) < 4.5 && "The page words are hard to read on that background.",
  contrast(button_text, button_color) < 4.5 && "The button words are hard to read on that color.",
  contrast(button_color, page_color) < 1.3 && "The buttons blend into the page background.",
].filter(Boolean).join(" ");

export function Theme({ colors, shopPage }: { colors: Colors | null | undefined; shopPage?: boolean }) {
  if (!colors || !Object.values(colors).every(isColor)) return null;
  const [ink, bg] = shopPage ? [colors.text_color, colors.page_color] : [PLAIN.text_color, PLAIN.page_color];
  const mix = (share: number) => `color-mix(in srgb,${ink} ${share}%,${bg})`;
  const names = {
    brand: colors.button_color, "on-brand": colors.button_text, bg, ink, line: ink, soft: mix(6), muted: mix(72), hair: mix(20), warn: contrast("#a11212", bg) < 4.5 ? ink : "#a11212",
  };
  return <style dangerouslySetInnerHTML={{ __html: `:root{${Object.entries(names).map(([name, value]) => `--${name}:${value}`).join(";")}}` }} />;
}
