import type { ShouldRevalidateFunction, ShouldRevalidateFunctionArgs } from "react-router";

const SECONDS = 30;
/**
 * The bar's own data (names, counts, what someone may do) stays for half a minute while someone only moves between pages,
 * so each page waits for less. Saving anything reads it again right away. So do pages that change what the bar counts.
 */
/** True when only the booking window opened or closed, so nothing behind it needs to be read again. */
const onlyWindow = ({ currentUrl, nextUrl, formMethod }: ShouldRevalidateFunctionArgs) => {
  const rest = (url: URL) => { const params = new URLSearchParams(url.search); params.delete("open"); return `${url.pathname}?${params}`; };
  return !formMethod && currentUrl.search !== nextUrl.search && rest(currentUrl) === rest(nextUrl);
};
/** For pages with a list of bookings. */
export const keepList: ShouldRevalidateFunction = (args) => (onlyWindow(args) ? false : args.defaultShouldRevalidate);

export function keepBar(): ShouldRevalidateFunction {
  let read = Date.now();
  return (args) => {
    const { formMethod, currentUrl, nextUrl, defaultShouldRevalidate } = args;
    if (onlyWindow(args)) return false;
    const moved = !formMethod && currentUrl.pathname !== nextUrl.pathname;
    const counted = [currentUrl, nextUrl].some((url) => /\/(messages|notifications|requests|plan)\b/.test(url.pathname));
    if (moved && !counted && Date.now() - read < SECONDS * 1000) return false;
    if (defaultShouldRevalidate) read = Date.now();
    return defaultShouldRevalidate;
  };
}
