/** The parts of a booking page that a shop can give its own name, with the usual names. */
export const LABELS = {
  about: "About us", where: "Where we are", services: "Services and prices", times: "Available times", button: "Ready for booking",
} as const;
export type Labels = Record<keyof typeof LABELS, string>;
const KEYS = Object.keys(LABELS) as (keyof Labels)[];
const words = (value: unknown, key: string) => { const one = (value as Record<string, unknown> | null)?.[key]; return typeof one === "string" ? one.trim().slice(0, 40) : ""; };

/** All names, with the usual one where the shop did not choose. */
export const labelsOf = (saved: unknown) => Object.fromEntries(KEYS.map((key) => [key, words(saved, key) || LABELS[key]])) as Labels;
/** Only the names that the shop changed. */
export const ownLabels = (all: unknown) => Object.fromEntries(KEYS.map((key) => [key, words(all, key)]).filter(([key, name]) => name && name !== LABELS[key as keyof Labels]));
