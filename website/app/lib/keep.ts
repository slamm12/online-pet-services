import type { ShouldRevalidateFunction } from "react-router";

const SECONDS = 30;
/**
 * The bar's own data (names, counts, what someone may do) stays for half a minute while someone only moves between pages,
 * so each page waits for less. Saving anything reads it again right away. So do pages that change what the bar counts.
 */
export function keepBar(): ShouldRevalidateFunction {
  let read = Date.now();
  return ({ formMethod, currentUrl, nextUrl, defaultShouldRevalidate }) => {
    const moved = !formMethod && currentUrl.pathname !== nextUrl.pathname;
    const counted = [currentUrl, nextUrl].some((url) => /\/(messages|notifications|requests|plan)\b/.test(url.pathname));
    if (moved && !counted && Date.now() - read < SECONDS * 1000) return false;
    if (defaultShouldRevalidate) read = Date.now();
    return defaultShouldRevalidate;
  };
}
