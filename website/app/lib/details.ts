import type { Question } from "./settings";

export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
export const isEmail = (value: string) => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
type Person = { name: string; email: string; mobile: string };

/** Step 2 of a booking: what the customer filled in, or what is wrong with it. The same check for a real booking and a trial. "you" is known already for a second pet. */
export function readDetails(form: FormData, questions: Question[], allowBiters: boolean, known: Person | null) {
  // Your own details are asked once, with the first pet.
  const you = known ?? { name: text(form, "name"), email: text(form, "email"), mobile: text(form, "mobile") };
  const answers = questions.map((question) => {
    const answer = text(form, `q-${question.id}`).slice(0, 300);
    const more = answer === "Yes" ? text(form, `q-${question.id}-more`).slice(0, 300) : "";
    return { id: question.id, question: question.question, answer: question.type === "text" || question.options?.includes(answer) ? answer + (more && `, ${more}`) : "" };
  });
  const kind = text(form, "kind");
  const missing = !you.name || !you.mobile || ["pet", "breed", "gender"].some((name) => !text(form, name)) || !["Dog", "Cat"].includes(kind)
    || questions.some((question, i) => question.required && !answers[i].answer);
  if (missing) return { error: "Please fill in everything that is needed." };
  if (!isEmail(you.email)) return { error: "Please check your email address." };
  if (!/^[+\d][\d\s()-]{6,19}$/.test(you.mobile)) return { error: "Please check your mobile number." };
  if (!known && !form.get("consent")) return { error: "Please read the privacy notice and tick the box." };
  return {
    you: { ...you, name: you.name.slice(0, 120) }, answers, call: !allowBiters && answers.some((answer) => answer.id === "bite" && /^Yes\b/.test(answer.answer)),
    pet: { name: text(form, "pet").slice(0, 60), kind, breed: text(form, "breed").slice(0, 60), gender: text(form, "gender").slice(0, 20), age: text(form, "age").slice(0, 30) },
  };
}
/** What is wrong with a promo code, in words. "data" is what the database says: a word, or the day it starts. */
export const PROMO_WRONG: Record<string, string> = { unknown: "We do not know this code. Check the spelling. You can book without it.", ended: "This code has ended. You can book without it.", off: "This code is not in use right now. You can book without it." };
