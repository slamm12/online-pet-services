import { useSyncExternalStore } from "react";
import { useRouteLoaderData } from "react-router";
import type { loader } from "../root";

/** The server cannot see the size of the screen, so it guesses from the browser's name. The page corrects itself when it opens. */
export const looksLikePhone = (request: Request) =>
  request.headers.get("Sec-CH-UA-Mobile") === "?1" || /Mobi|iPhone|Android.+Mobile/.test(request.headers.get("User-Agent") ?? "");

function useScreen(query: string, guess: boolean) {
  return useSyncExternalStore(
    (changed) => {
      const media = matchMedia(query);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => matchMedia(query).matches,
    () => guess,
  );
}
const useGuess = () => useRouteLoaderData<typeof loader>("root")?.phone ?? false;
/** Owner and staff pages change to their phone form below this width. */
export const usePhone = () => useScreen("(max-width:767px)", useGuess());
/** Customer pages are side by side from this width. */
export const useWide = () => useScreen("(min-width:960px)", !useGuess());
