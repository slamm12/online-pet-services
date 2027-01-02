import type { Route } from "./+types/book.call";
import CallFirst from "../lib/page-call";
import { findBranch } from "../server/shop";

export async function loader({ url }: Route.LoaderArgs) {
  const { branch, title } = await findBranch(url.searchParams.get("shop"));
  return { slug: branch.slug, title, phone: branch.phone, max: branch.kg_max, biters: branch.allow_biters };
}

export default function CallPage(props: Route.ComponentProps) {
  return <CallFirst {...props} />;
}
