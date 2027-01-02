/** The parts of a booking page that a shop can give its own name, with the usual names. */
export const LABELS = {
  about: "About us", where: "Where we are", services: "Services and prices", times: "Available times", button: "Ready for booking",
} as const;
type Name = keyof typeof LABELS;
export type Labels = Record<Name, string>;
/** How long the help text of a question on the booking form can be. */
export const HELP_LENGTH = 200;
const NAMES = Object.keys(LABELS) as Name[];
const words = (value: unknown, key: string, length: number) => { const one = (value as Record<string, unknown> | null)?.[key]; return typeof one === "string" ? one.trim().slice(0, length) : ""; };

/** All names, with the usual one where the shop did not choose. */
export const labelsOf = (saved: unknown) => Object.fromEntries(NAMES.map((key) => [key, words(saved, key, 40) || LABELS[key]])) as Labels;
/** Only what the shop wrote itself. */
export const ownLabels = (all: unknown) => Object.fromEntries(Object.entries(labelsOf(all)).filter(([key, name]) => name && name !== LABELS[key as Name]));
