import { Form, useNavigation } from "react-router";
import type { Route } from "./+types/admin.default-plan";
import { AdminPage, Notice, SAMPLE_PRICES, type Result } from "../lib/admin";
import { readPlan, type PlanNumbers } from "../lib/plan";
import { PlanPrices, PlanTable } from "../lib/plan-form";
import { explainAdmin } from "../server/admin";
import { must } from "../server/db";
import { signedIn, type SessionDb } from "../server/session";

const read = async (db: SessionDb) => must(await db.rpc("admin_default_plan")) as unknown as PlanNumbers;
export const loader = ({ context }: Route.LoaderArgs) => read(context.get(signedIn).db);

export async function action({ context, request }: Route.ActionArgs): Promise<Result> {
  const { db } = context.get(signedIn);
  const { error } = await db.rpc("admin_save_default_plan", { p_plan: readPlan(await request.formData(), await read(db)) });
  return error ? { error: explainAdmin(error) } : { notice: "Saved. New shops start with these numbers." };
}

export default function DefaultPlan({ loaderData: plan, actionData }: Route.ComponentProps) {
  return (
    <AdminPage on="Default plan" title="Default plan">
      <Form method="post" className="stack">
        <div className="row between"><p>Every new shop starts with these numbers. To change one shop, open Shops, then Plan.</p><button disabled={useNavigation().state !== "idle"}>Save</button></div>
        {actionData?.error && <p className="err" role="alert">{actionData.error}</p>}
        <PlanTable plan={plan} />
        <div className="cols"><PlanPrices plan={plan} /></div>
        {SAMPLE_PRICES}<p>Shops you already have keep their own numbers.</p>
      </Form>
      <Notice result={actionData} />
    </AdminPage>
  );
}
