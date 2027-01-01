import { Link } from "react-router";
import type { Route } from "./+types/book.call";
import { findBranch } from "../server/shop";

export async function loader({ url }: Route.LoaderArgs) {
  const { branch } = await findBranch(url.searchParams.get("shop"));
  return { slug: branch.slug, phone: branch.phone, max: branch.kg_max, biters: branch.allow_biters };
}

export default function CallFirst({ loaderData: { slug, phone, max, biters } }: Route.ComponentProps) {
  const who = [max && `over ${max} kg`, !biters && "that have bitten someone"].filter(Boolean).join(", or pets ");
  return (
    <main>
      <h1>Please call the shop first</h1>
      <p>Pets {who} cannot be booked online.</p>
      <p>The shop may still be able to help. You have not paid anything.</p>
      <p><strong>{phone}</strong></p>
      <p><Link to={`/book?shop=${slug}`}>Back to the shop</Link></p>
    </main>
  );
}
