import { whenText, lengthText, peso, type Extra } from "./format";
import { Line } from "./ui";

type Prices = { price_small: number; price_big: number; price_xl: number; knots_some: number; knots_heavy: number };

/** What the booking should cost for the sizes the customer chose. Knots are checked at the shop. */
export function Expected({ pets, paying, onlyShop }: { pets: (Prices & { size: string })[]; paying: number; onlyShop?: boolean }) {
  let [low, high, knots] = [0, 0, 0];
  for (const pet of pets) {
    const more = (price: number) => Math.max(0, price - pet.price_small);
    const [big, xl] = [more(pet.price_big), more(pet.price_xl)];
    const [from, to] = pet.size === "small" ? [0, 0] : pet.size === "big" ? [big, big] : pet.size === "xl" ? [xl, xl] : [0, Math.max(big, xl)];
    low += from; high += to; knots += pet.knots_some + pet.knots_heavy;
  }
  const show = (amount: number) => peso(amount + low) + (high > low ? ` to ${peso(amount + high)}` : "");
  return (
    <>
      <Line name="Expected to pay at the shop" className="ex">{show(0)}</Line>
      {!onlyShop && <Line name="Expected total for your pet’s size" className="ex exp">{show(paying)}</Line>}
      {!onlyShop && knots > 0 && <p className="small">Knots could add more.</p>}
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
        <p>{time ? <><strong className="when">{whenText(time)}</strong><br />{lengthText(minutes)}</> : <span className="muted">No time chosen yet</span>}</p>
        <div><Line name="Base price">{peso(base)}</Line>{extras.map((extra) => <Line key={extra.name} name={extra.name}>{peso(extra.price)}</Line>)}</div>
      </div>
      <div><Line name="Pay now" className="total">{peso(amount)}</Line>{expected}</div>
    </>
  );
}
