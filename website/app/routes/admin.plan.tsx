import { useState } from "react";
import { Form, useNavigation } from "react-router";
import type { Route } from "./+types/admin.plan";
import { AdminPage, Notice, PaymentWindow, SAMPLE_PRICES, type Result } from "../lib/admin";
import { addDays, dayKey, longDay, peso, plural } from "../lib/format";
import { bill, branchCount, limits, overBy, readPlan, subscription, type Plan, type PlanNumbers } from "../lib/plan";
import { PlanPrices, PlanTable } from "../lib/plan-form";
import { Line } from "../lib/ui";
import { explainAdmin, oneShop, tellOwners } from "../server/admin";
import { must } from "../server/db";
import { signedIn } from "../server/session";

export async function loader({ context, params }: Route.LoaderArgs) {
  const { db } = context.get(signedIn);
  const [shop, standard] = await Promise.all([oneShop(db, params.shop), db.rpc("admin_default_plan")]);
  return { shop, standard: must(standard) as unknown as PlanNumbers };
}

export async function action({ context, params, request }: Route.ActionArgs) {
  const { db } = context.get(signedIn);
  const shop = await oneShop(db, params.shop);
  const form = await request.formData();
  const plan = readPlan(form, shop.plan);
  const [was, will] = [overBy(shop, shop.plan), overBy(shop, plan)];
  const lower = will.logins > was.logins || will.branches > was.branches;
  // The new limit is below what the shop uses, so show what happens first.
  if (lower && !form.has("sure")) return { ask: plan, result: null };
  const { error } = await db.rpc("admin_save_plan", { p_shop: shop.id, p_plan: plan });
  if (error) return { ask: null, result: { error: explainAdmin(error) } };
  const now = await oneShop(db, shop.id);
  const [before, after] = [bill(shop, shop.plan).total, bill(now, now.plan).total];
  let told = "";
  if (lower) {
    const over = [will.logins && `${shop.users.length} logins, and the limit is ${limits(plan).logins}`, will.branches && `${branchCount(shop.branches.length)}, and the limit is ${limits(plan).branches}`].filter(Boolean).join("; ");
    told = await tellOwners(shop, "Your plan changed, please check", `${shop.name} now uses more than its plan includes: ${over}.\n\nEveryone can still log in and all bookings stay. Please tell us by ${longDay(now.plan.over_until ?? addDays(dayKey(), 14))} what to remove, or that you want to keep it for the extra price.\n\nThe monthly total is now ${peso(after)}.`);
  } else if (before !== after) told = await tellOwners(shop, "Your monthly total changed", `The monthly total for ${shop.name} is now ${peso(after)}. It was ${peso(before)}.`);
  return { ask: null, result: { notice: `Saved. The monthly total for ${shop.name} is ${peso(after)}. ${told}` } };
}

export default function PlanPage({ loaderData: { shop, standard }, actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  const ask = actionData?.ask ?? null;
  const [dismissed, setDismissed] = useState<Plan | null>(null);
  // What is in the form, for the total that changes while typing. "start" fills the fields.
  const [start, setStart] = useState<{ key: number; plan: Plan }>({ key: 0, plan: shop.plan });
  const [typed, setTyped] = useState<Plan>(shop.plan);
  const [paying, setPaying] = useState(false);
  const [paid, setPaid] = useState<Result>(null);
  const fill = (plan: Plan) => { setStart({ key: start.key + 1, plan }); setTyped(plan); };
  const { lines, total } = bill(shop, typed);

  if (ask && ask !== dismissed) {
    const over = overBy(shop, ask);
    const hidden = Object.entries(ask).filter(([, value]) => value === null || typeof value !== "boolean");
    const keep = [over.logins && [`remove ${plural(over.logins, "login")}`, over.logins, ask.login_price], over.branches && ["close a branch", over.branches, ask.branch_price]].filter((one) => !!one) as [string, number, number][];
    return (
      <AdminPage on="Shops" title={`${shop.name} uses more than this`} phone>
        <div className="box">
          {over.logins > 0 && <><Line name="New login limit"><strong>{limits(ask).logins}</strong></Line><Line name="Logins in use"><strong>{shop.users.length}</strong></Line></>}
          {over.branches > 0 && <><Line name="New branch limit"><strong>{limits(ask).branches}</strong></Line><Line name="Branches in use"><strong>{shop.branches.length}</strong></Line></>}
        </div>
        <div><strong>If you save this:</strong><ul>
          <li>Everyone can still log in and all bookings stay.</li>
          <li>The owner gets an email, with 14 days to {keep.map(([what, count, price]) => `ask us to ${what} or keep ${count === 1 ? "it" : "them"} for ${peso(count * price)} a month`).join(", and to ")}.</li>
          <li>The shop cannot add more until it is back within the limit.</li><li>Nothing is removed automatically.</li></ul></div>
        <Form method="post" className="row go">
          {hidden.map(([name, value]) => <input key={name} type="hidden" name={name} value={String(value ?? "")} />)}
          <button type="button" className="alt" onClick={() => { fill(ask); setDismissed(ask); }}>Go back</button>
          <button name="sure" value="1" disabled={busy}>Save and email the owner</button>
        </Form>
      </AdminPage>
    );
  }
  return (
    <AdminPage on="Shops" title={`Plan for ${shop.name}`} back={`/admin/shops/${shop.id}`}>
      <Form method="post" className="stack" key={start.key} onChange={(event) => setTyped(readPlan(new FormData(event.currentTarget), shop.plan))}>
        <div className="row between">
          <p>These numbers are for this shop only. {subscription(shop)}, {shop.plan.in_trial ? "first" : "next"} payment due {longDay(shop.plan.due_on)}.</p>
          <div className="row"><button type="button" className="alt" onClick={() => fill({ ...typed, ...standard, trial_days: shop.plan.in_trial ? standard.trial_days : shop.plan.trial_days })}>Use the default plan</button><button disabled={busy}>Save</button></div>
        </div>
        {actionData?.result?.error && <p className="err" role="alert">{actionData.result.error}</p>}
        <PlanTable plan={start.plan} shop={shop} now={typed} />
        <div className="cols">
          <PlanPrices plan={start.plan} trialOver={!shop.plan.in_trial} />
          <section className="box stack"><h2>Monthly total</h2>
            <div aria-live="polite">{lines.map(([name, amount]) => <Line key={name} name={name}>{amount < 0 ? `less ${peso(-amount)}` : peso(amount)}</Line>)}<Line name="Total each month" className="total">{peso(total)}</Line>{SAMPLE_PRICES}</div>
            <p>A booking for several pets counts as one. Cancelled ones do not count.</p>
            <div><button type="button" className="alt" onClick={() => setPaying(true)}>Record a payment</button></div>
            {shop.payments.length > 0 && <div><strong>Payments recorded</strong>{shop.payments.map((one, i) => <Line key={i} name={`${longDay(one.paid_on)}, ${one.how}`}>{peso(one.amount)}</Line>)}</div>}
          </section>
        </div>
      </Form>
      {paying && <PaymentWindow shop={shop} close={() => setPaying(false)} onDone={(result) => { setPaying(false); setPaid(result); fill(shop.plan); }} />}
      <Notice result={actionData?.result} /><Notice result={paid} />
    </AdminPage>
  );
}
