import { useLayoutEffect, useRef } from "react";

/** One set of timings for the whole site. The same numbers are in app.css as --quick and --ease. */
const QUICK = 200;
const EASE = "cubic-bezier(.2,.7,.3,1)";
const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

/**
 * Lets something fade away after it closed. The real one is gone at once, so nobody waits for the effect:
 * what fades is a picture of it that cannot be pressed and that screen readers do not see.
 */
export function leave(box: HTMLElement) {
  if (still() || !box.isConnected) return;
  const { left, top, width, height } = box.getBoundingClientRect();
  if (!width || !height) return;
  const ghost = box.cloneNode(true) as HTMLElement;
  const scrolled = [box, ...box.querySelectorAll<HTMLElement>("*")].flatMap((one, i) => (one.scrollTop ? [[i, one.scrollTop]] : []));
  ghost.querySelectorAll("iframe,script").forEach((one) => one.removeAttribute("src"));
  ghost.inert = true;
  ghost.ariaHidden = "true";
  ghost.classList.add("leaving");
  const dialog = box instanceof HTMLDialogElement;
  const small = getComputedStyle(box).position === "absolute";
  const parent = small ? box.parentElement! : document.body;
  if (!small) Object.assign(ghost.style, { position: "fixed", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, maxWidth: "none", maxHeight: "none", margin: "0" });
  queueMicrotask(() => {
    // Still there: it did not close after all.
    if (box.isConnected && !(dialog && !(box as HTMLDialogElement).open)) return;
    if (!parent.isConnected) return;
    // The next step of a booking has its own dark page behind it.
    if (document.querySelector(".popw:not(.leaving)")) ghost.style.background = "none";
    const shade = dialog ? document.createElement("div") : null;
    if (shade) { shade.className = "shade leaving"; parent.appendChild(shade); }
    parent.appendChild(ghost);
    const all = [ghost, ...ghost.querySelectorAll<HTMLElement>("*")];
    scrolled.forEach(([i, by]) => { all[i].scrollTop = by; });
    const end = () => { ghost.remove(); shade?.remove(); };
    const away = box.id === "menu" ? "translateX(-100%)" : small ? "translateY(-6px)" : "translateY(16px)";
    const inner = ghost.querySelector<HTMLElement>(".pop") ?? ghost;
    inner.animate([{ transform: "none" }, { transform: away }], { duration: QUICK, easing: EASE, fill: "forwards" });
    shade?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: QUICK, fill: "forwards" });
    ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: QUICK, easing: "ease-in", fill: "forwards" }).finished.then(end, end);
  });
}
/** For anything that opens and closes: <nav ref={fadesOut}>. */
export const fadesOut = (box: HTMLElement | null) => () => { if (box) leave(box); };

/** Slides a calendar a little to the side when it shows another day, week or month. It can be pressed all the time. */
export function useGlide<T extends HTMLElement>(shown: string) {
  const box = useRef<T>(null);
  const before = useRef(shown);
  useLayoutEffect(() => {
    if (before.current === shown) return;
    const from = shown > before.current ? 16 : -16;
    before.current = shown;
    if (!still()) box.current?.animate([{ opacity: 0.2, transform: `translateX(${from}px)` }, { opacity: 1, transform: "none" }], { duration: QUICK, easing: EASE });
  }, [shown]);
  return box;
}
