import { useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/admin.shops";
import { AdminPage, FeeButton, Notice, OverNote, ShopButtons, tel, type Result } from "../lib/admin";
import { peso, shortDay } from "../lib/format";
import { bill, isOver, subscription, type AdminShop } from "../lib/plan";
import { usePhone } from "../lib/screen";
import { allShops } from "../server/admin";
import { signedIn } from "../server/session";

export const loader = ({ context }: Route.LoaderArgs) => allShops(context.get(signedIn).db);

const Sites = ({ shop }: { shop: AdminShop }) => shop.branches.map((branch) => <Link key={branch.id} to={`/book?shop=${branch.slug}`} aria-label={`Website of ${shop.name} ${branch.name}`}>{branch.name}</Link>);

export default function Shops({ loaderData: shops }: Route.ComponentProps) {
  const phone = usePhone();
  const [result, setResult] = useState<Result>(null);
  const add = <Link className="btn" to="/admin/shops/new">{phone ? "+ Add a shop" : "Add a shop"}</Link>;
  return (
    <AdminPage on="Shops" title="Shops" head={phone}>
      {!phone && <div className="row between"><h1 tabIndex={-1}>Shops</h1>{add}</div>}
      <p className="small muted" style={{ maxWidth: "none" }}>Monthly totals use sample prices.{!phone && " Change them under Default plan, or under Plan for one shop."}</p>
      {result?.error && <p className="err" role="alert">{result.error}</p>}
      {phone ? shops.map((shop) => (
        <section key={shop.id} className="box sbox">
          <div className="line"><h2><Link to={`/admin/shops/${shop.id}`}>{shop.name}</Link></h2><strong>{subscription(shop)}</strong></div>
          <p>{shop.client.owner_name || "No owner yet"}{shop.client.mobile && <>, <a className="telb" href={tel(shop.client.mobile)}>{shop.client.mobile}</a></>}<br />{peso(bill(shop, shop.plan).total)} a month, due {shortDay(shop.plan.due_on)}</p>
          <div className="sites"><span>Website:</span><Sites shop={shop} /></div>
          <OverNote shop={shop} />
          <Link className="btn alt" to={`/admin/shops/${shop.id}`}>Details</Link>
          <div className="acts"><FeeButton shop={shop} onDone={setResult} /><ShopButtons shop={shop} onDone={setResult} /></div>
        </section>
      )) : (
        <>
          <table className="ctab">
            <thead><tr>{["Shop", "Owner", "Booking pages", "Subscription", "Monthly", "Due date", "Actions"].map((one) => <th key={one} scope="col">{one}</th>)}</tr></thead>
            <tbody>
              {shops.map((shop) => (
                <tr key={shop.id}>
                  <th scope="row"><Link to={`/admin/shops/${shop.id}`}>{shop.name}</Link></th>
                  <td>{shop.client.owner_name || "No owner yet"}<br /><span className="nw">{shop.client.mobile || <span className="muted">No number yet</span>}</span></td>
                  <td><div className="sites"><Sites shop={shop} /></div></td>
                  <td><span className="nw">{subscription(shop)}</span>{isOver(shop, shop.plan) && <><br /><strong className="err nw">Over its limit</strong></>}</td>
                  <td className="nw">{peso(bill(shop, shop.plan).total)}<span className="ex"> a month</span></td>
                  <td className="nw"><span className="ex">Due </span>{shortDay(shop.plan.due_on)}<br /><FeeButton shop={shop} onDone={setResult} /></td>
                  <td><div className="acts"><Link className="btn alt" to={`/admin/shops/${shop.id}`} aria-label={`Details of ${shop.name}`}>Details</Link><ShopButtons shop={shop} onDone={setResult} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Press a booking page to open that branch’s website.</p>
        </>
      )}
      {phone && <div className="foot">{add}</div>}
      <Notice result={result} />
    </AdminPage>
  );
}
