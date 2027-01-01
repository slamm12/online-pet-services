import { whenText, lengthText, peso, type Extra } from "./format";
import { Line } from "./ui";

type Prices = { price_small: number; price_big: number; price_xl: number; knots_some: number; knots_heavy: number };

/** What the whole visit should cost for the size the customer chose. Knots are checked at the shop. */
export function Expected({ service, size, paying, onlyShop }: { service: Prices; size: string; paying: number; onlyShop?: boolean }) {
  const more = (price: number) => Math.max(0, price - service.price_small);
  const [big, xl] = [more(service.price_big), more(service.price_xl)];
  const [low, high] = size === "small" ? [0, 0] : size === "big" ? [big, big] : size === "xl" ? [xl, xl] : [0, Math.max(big, xl)];
  const show = (amount: number) => peso(amount + low) + (high > low ? ` to ${peso(amount + high)}` : "");
  return (
    <>
      <Line name="Expected to pay at the shop" className="ex">{show(0)}</Line>
      {!onlyShop && <Line name="Expected total for your pet’s size" className="ex exp">{show(paying)}</Line>}
      {!onlyShop && service.knots_some + service.knots_heavy > 0 && <p className="small">Knots could add more.</p>}
    </>
  );
}

/** "Your booking": the box that stays beside every step on a computer. */
export function Summary({ pet, service, base, extras, time, minutes, amount, expected }: {
  pet?: string; service: string; base: number; extras: Extra[]; time: string | null; minutes: number; amount: number; expected?: React.ReactNode;
}) {
  return (
    <>
      <h2>Your booking</h2>
      <div className="stack tight">
        <p>{pet && <><strong>{pet}</strong>, </>}<strong>{service}</strong>{extras.map((extra) => <span key={extra.name}><br />{extra.name}</span>)}</p>
        <p>{time ? <>{whenText(time)}<br />{lengthText(minutes)}</> : <span className="muted">No time chosen yet</span>}</p>
        <div><Line name="Base price">{peso(base)}</Line>{extras.map((extra) => <Line key={extra.name} name={extra.name}>{peso(extra.price)}</Line>)}</div>
      </div>
      <div><Line name="Pay now" className="total">{peso(amount)}</Line>{expected}</div>
    </>
  );
}
