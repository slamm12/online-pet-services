import { Link } from "react-router";
import type { Route } from "../routes/+types/book.call";
import { Pop } from "./ui";

export default function CallFirst({ loaderData: { slug, title, phone, max, biters } }: Route.ComponentProps) {
  const who = [max && `over ${max} kg`, !biters && "that have bitten someone"].filter(Boolean);
  const home = `/book?shop=${slug}`;
  return (
    <Pop title="Please call the shop first" shop={title} close={home} message>
      <p>Pets {who.join(", or pets ")}{who.length > 1 && ","} cannot be booked online.</p>
      <p>The shop may still be able to help. You have not paid anything.</p>
      <p className="big">{phone}</p>
      <div className="row go"><Link className="btn" to={home}>Back to home page</Link></div>
    </Pop>
  );
}
