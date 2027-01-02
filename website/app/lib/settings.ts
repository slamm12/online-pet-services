import { longDay, type Hours, type SpecialDay } from "./format";
import { HELP_LENGTH, labelsOf, type Labels } from "./labels";
import { isColor, lookOf, type Colors, type Look } from "./theme";

export type Question = { id: string; question: string; type: "text" | "choice" | "list" | "size" | "extras"; options?: string[]; required: boolean; hidden?: boolean; /** A short text under the question. */ help?: string };
export type Service = {
  id: string | null; name: string; description: string; minutes: number; price_small: number; price_big: number; price_xl: number; knots_some: number; knots_heavy: number; hidden: boolean;
};
export type ExtraService = { id: string | null; name: string; price: number; minutes: number };
export type Business = Colors & { theme: Look; name: string; description: string; logo: string; /** Saved without the names that are the usual ones: see ownLabels. */ labels: Labels };
export type Branch = { name: string; address: string; map_url: string; phone: string; facebook: string; notice_email: string; info: string; hours: Hours; lunch: boolean; special: SpecialDay[]; photos: string[] };
export type Services = { services: Service[]; extras: ExtraService[]; kg_small: number; kg_big: number; big_minutes: number; xl_minutes: number; some_minutes: number; heavy_minutes: number };
export type Rules = {
  disclaimer: string; accepts: string; email_message: string; kg_max: number | null; allow_biters: boolean; capacity: number; clean_minutes: number; lead_hours: number; ahead_days: number; cutoff_hours: number; moves: string;
};
export type BookingForm = { questions: Question[]; terms: string; tick: string };
export type Settings = { business: Business; branch: Branch; services: Services; rules: Rules; form: BookingForm };
/** Each of these saves all its fields with one button. */
export type Tab = keyof Settings;
/** Every page of the settings. */
export type Page = Tab | "promos";
export type Promo = { id: string; code: string; percent: number | null; amount: number | null; start_date: string; end_date: string; active: boolean };

export const TABS: [Page, string, string][] = [
  ["business", "1. Business", "Name, logo, colors, headings"], ["branch", "2. Branch", "Address, open hours, photos"], ["services", "3. Services and prices", "Services, sizes and extras"],
  ["rules", "4. Booking rules", "Times, notice and limits"], ["form", "5. Booking form", "Questions, terms and conditions"], ["promos", "6. Promo codes", "Discounts"],
];
export const isTab = (value: string | undefined): value is Page => TABS.some(([tab]) => tab === value);
/** Settings of the whole shop. The others belong to one branch. */
export const WHOLE_SHOP: Page[] = ["business", "form", "promos"];

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MAX_PHOTOS = 5;
/** Asked while choosing a service, because the answers decide the price and the length. They can be reworded or turned off. */
export const SERVICE_QUESTIONS: Question[] = [
  { id: "size", question: "About how heavy is your pet?", type: "size", required: true },
  { id: "extras", question: "Would you like any extras?", type: "extras", required: false },
];
const SERVICE_IDS = SERVICE_QUESTIONS.map((one) => one.id);
/** What a shop asks. Older shops have no row for the two service questions yet, and an old vaccine question that is not used anymore. */
export const questionsOf = (saved: unknown): Question[] => {
  const list = (saved as Question[]).filter((one) => one.id !== "vax");
  return [...SERVICE_QUESTIONS.map((one) => list.find(({ id }) => id === one.id) ?? one), ...list.filter((one) => !SERVICE_IDS.includes(one.id))];
};
/** The two service questions in the shop's own words, or null when the shop does not ask. */
export const serviceAsks = (saved: unknown) => {
  const [size, extras] = SERVICE_IDS.map((id) => questionsOf(saved).find((one) => one.id === id && !one.hidden));
  return { size: size?.question ?? null, extras: extras?.question ?? null, sizeHelp: size?.help, extrasHelp: extras?.help };
};
/** Ready-made questions a shop can add with one press. */
export const IDEAS: Question[] = [
  { id: "sick", question: "Any health problems or medicine?", type: "text", required: false },
  { id: "bite", question: "Has your pet ever bitten someone?", type: "choice", options: ["Yes", "No"], required: true },
  { id: "touch", question: "Does your pet hate being touched anywhere?", type: "text", required: false },
  { id: "last", question: "When was the last grooming?", type: "choice", options: ["Recently", "Long ago", "Never"], required: false },
  { id: "cut", question: "Haircut you want, or anything else", type: "text", required: false },
];
/** The usual words beside the box customers tick. Nothing is saved for a shop that keeps them. */
export const TICK = "I agree to these prices and rules, and to the shop's terms and conditions.";
/** The booking rules use these answers, so they stay Yes and No. */
export const YES_NO = ["bite"];

/** What happened after Save. "ready" means that this was the last thing customers were waiting for. */
export type Saved = { error?: string; notice?: string; picture?: string; ready?: boolean } | undefined;

/** What a shop still needs before customers can book. */
export const stillNeeded = (branch: { address: string; phone: string; notice_email: string; hours: unknown }, services: { hidden: boolean }[]): [string, Tab][] => [
  !branch.address && ["the address", "branch"], !branch.phone && ["the phone number", "branch"], !branch.notice_email && ["the email for notifications", "branch"],
  !(branch.hours as Hours).some(Boolean) && ["open hours", "branch"], !services.some((service) => !service.hidden) && ["at least one service to show", "services"],
].filter((one) => one !== false) as [string, Tab][];

// ---------- checking what was sent ----------

type Loose = Record<string, unknown>;
const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const words = (value: unknown, length: number) => String(value ?? "").trim().slice(0, length);
const whole = (value: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(value) || 0)));
const list = (value: unknown, length: number) => (Array.isArray(value) ? value.filter(isObject).slice(0, length) : []);
const day = (value: unknown) => (/^\d{4}-\d\d-\d\d$/.test(String(value)) && !Number.isNaN(Date.parse(String(value))) ? String(value) : "");
const color = (value: unknown) => (isColor(String(value).toLowerCase()) ? String(value).toLowerCase() : "#111111");
const ids = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Keeps only known fields, in the right form. */
export const clean: { [K in Tab]: (data: Loose) => Settings[K] } = {
  business: (data) => ({
    name: words(data.name, 80), description: words(data.description, 2000), logo: words(data.logo, 200),
    button_color: color(data.button_color), button_text: color(data.button_text), page_color: color(data.page_color), text_color: color(data.text_color), accent_color: data.accent_color ? color(data.accent_color) : "", theme: lookOf(data.theme), labels: labelsOf(data.labels),
  }),
  branch: (data) => ({
    name: words(data.name, 60), address: words(data.address, 200), map_url: words(data.map_url, 500), phone: words(data.phone, 40), facebook: words(data.facebook, 200), notice_email: words(data.notice_email, 254), info: words(data.info, 1000),
    hours: Array.from({ length: 7 }, (_, i) => {
      const hours = Array.isArray(data.hours) ? data.hours[i] : null;
      return Array.isArray(hours) ? [whole(hours[0], 0, 1440), whole(hours[1], 0, 1440)] : null;
    }),
    lunch: data.lunch === true,
    special: list(data.special, 60).map((one) => ({
      start_date: day(one.start_date), end_date: day(one.end_date) || day(one.start_date),
      opens: one.opens === null ? null : whole(one.opens, 0, 1440), closes: one.opens === null ? null : whole(one.closes, 0, 1440),
    })).filter((one) => one.start_date).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    photos: (Array.isArray(data.photos) ? data.photos : []).map(String).slice(0, MAX_PHOTOS),
  }),
  services: (data) => ({
    services: list(data.services, 50).map((one) => ({
      id: ids(one.id), name: words(one.name, 80), description: words(one.description, 500), minutes: whole(one.minutes, 5, 720), price_small: whole(one.price_small, 0, 1e6),
      price_big: whole(one.price_big, 0, 1e6), price_xl: whole(one.price_xl, 0, 1e6), knots_some: whole(one.knots_some, 0, 1e6), knots_heavy: whole(one.knots_heavy, 0, 1e6), hidden: one.hidden === true,
    })),
    extras: list(data.extras, 30).map((one) => ({ id: ids(one.id), name: words(one.name, 80), price: whole(one.price, 0, 1e6), minutes: whole(one.minutes, 0, 720) })),
    kg_small: whole(data.kg_small, 1, 200), kg_big: whole(data.kg_big, 1, 200), big_minutes: whole(data.big_minutes, 0, 600), xl_minutes: whole(data.xl_minutes, 0, 600),
    some_minutes: whole(data.some_minutes, 0, 600), heavy_minutes: whole(data.heavy_minutes, 0, 600),
  }),
  rules: (data) => ({
    disclaimer: words(data.disclaimer, 1000), accepts: ["dogs", "cats"].includes(String(data.accepts)) ? String(data.accepts) : "both", email_message: words(data.email_message, 300),
    kg_max: Number(data.kg_max) > 0 ? whole(data.kg_max, 1, 200) : null, allow_biters: data.allow_biters === true, capacity: whole(data.capacity, 1, 50), clean_minutes: whole(data.clean_minutes, 0, 120),
    lead_hours: whole(data.lead_hours, 0, 720), ahead_days: whole(data.ahead_days, 1, 120), cutoff_hours: whole(data.cutoff_hours, 0, 720), moves: data.moves === "approve" ? "approve" : "auto",
  }),
  form: (data) => ({
    terms: words(data.terms, 8000), tick: words(data.tick, 300) === TICK ? "" : words(data.tick, 300),
    questions: list(data.questions, 22).map((one) => {
      const id = words(one.id, 40).replace(/[^a-z0-9-]/gi, "");
      const type = SERVICE_IDS.includes(id) ? (id as "size" | "extras") : one.type === "choice" || one.type === "list" ? one.type : "text";
      const options = (Array.isArray(one.options) ? one.options : []).map((option) => words(option, 60)).filter(Boolean).slice(0, 12);
      const help = words(one.help, HELP_LENGTH);
      return { id, question: words(one.question, 120), type, ...(help && { help }), ...(["text", "size", "extras"].includes(type) ? {} : { options: YES_NO.includes(id) ? ["Yes", "No"] : options }), required: one.required === true, ...(one.hidden === true ? { hidden: true } : {}) };
    }),
  }),
};

/** What is wrong, in plain words, or nothing. "other" holds a few settings from the other pages. */
export const problem: { [K in Tab]: (data: Settings[K], other: { kg_big: number; kg_max: number | null }) => string | false | undefined } = {
  business: (data) => !data.name && "Please fill in the shop name.",
  branch: (data) => {
    if (!data.name || !data.address || !data.phone) return "Please fill in the branch name, address and phone number.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.notice_email)) return "Please check the email for notifications.";
    if (data.map_url && !/^https:\/\//i.test(data.map_url)) return "The map link must start with https://";
    const wrong = data.hours.findIndex((hours) => hours && hours[1] <= hours[0]);
    if (wrong >= 0) return `${DAYS[wrong]} must close after it opens.`;
    const special = data.special.find((one) => one.opens !== null && one.closes! <= one.opens);
    if (special) return `${longDay(special.start_date)} must close after it opens.`;
    if (data.special.some((one) => one.end_date < one.start_date)) return "Holidays and special days: the end date must be on or after the start date.";
    if (data.special.some((one, i) => data.special.some((other, j) => j > i && one.start_date <= other.end_date && other.start_date <= one.end_date))) return "The same date is listed twice under Holidays and special days.";
  },
  services: (data, { kg_max }) => {
    if (data.services.some((one) => !one.name) || data.extras.some((one) => !one.name)) return "Please give every service and extra a name.";
    const free = data.services.find((one) => one.price_small < 1);
    if (free) return `${free.name}: please fill in the price.`;
    const wrong = data.services.find((one) => one.price_big < one.price_small || one.price_xl < one.price_big);
    if (wrong) return `${wrong.name}: bigger sizes cannot cost less than smaller ones.`;
    const names = data.services.map((one) => one.name.toLowerCase());
    if (new Set(names).size < names.length) return "Two services have the same name.";
    if (data.kg_big <= data.kg_small) return "The big size must be heavier than the small size.";
    if (kg_max && data.kg_big >= kg_max) return `Pets over ${kg_max} kg must call first (see Booking rules), so Big must be lighter than that.`;
  },
  rules: (data, { kg_big }) => {
    if (!data.disclaimer) return "Please fill in the booking disclaimer.";
    if (data.kg_max && data.kg_max <= kg_big) return `The weight limit must be more than ${kg_big} kg, where the big size ends. Or leave it empty.`;
  },
  form: (data) => {
    if (data.questions.some((one) => !one.id || !one.question)) return "Please write the question.";
    const short = data.questions.find((one) => ["choice", "list"].includes(one.type) && (one.options!.length < 2 || new Set(one.options).size < one.options!.length));
    if (short) return `${short.question} needs at least two different choices.`;
    if (new Set(data.questions.map((one) => one.id)).size < data.questions.length) return "The same question is there twice.";
  },
};
