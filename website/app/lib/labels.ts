/** The parts of a booking page that a shop can give its own name, with the usual names. */
export const LABELS = {
  about: "About us", where: "Where we are", services: "Services and prices", times: "Available times", button: "Ready for booking",
} as const;
type Name = keyof typeof LABELS;
/** The parts that can also have a short help text under the name. */
export const HELPED = ["about", "where", "services", "times"] as const;
type Help = `${(typeof HELPED)[number]}_help`;
export type Labels = Record<Name, string> & Record<Help, string>;
export const HELP_LENGTH = 200;
const NAMES = Object.keys(LABELS) as Name[];
const HELPS = HELPED.map((one) => `${one}_help` as const);
const words = (value: unknown, key: string, length: number) => { const one = (value as Record<string, unknown> | null)?.[key]; return typeof one === "string" ? one.trim().slice(0, length) : ""; };

/** All names, with the usual one where the shop did not choose, and all help texts, empty where there is none. */
export const labelsOf = (saved: unknown) => Object.fromEntries([...NAMES.map((key) => [key, words(saved, key, 40) || LABELS[key]]), ...HELPS.map((key) => [key, words(saved, key, HELP_LENGTH)])]) as Labels;
/** Only what the shop wrote itself. */
export const ownLabels = (all: unknown) => Object.fromEntries(Object.entries(labelsOf(all)).filter(([key, name]) => name && name !== LABELS[key as Name]));
