import { useContext, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { action } from "../routes/settings";
import { Toast } from "./settings-page";
import { dayKey, offText, peso, shortDay } from "./format";
import type { Promo } from "./settings";
import { Looking, Modal, Scroll } from "./ui";

type Kind = "percent" | "amount";
/** The type of discount and its number. Changing the type starts the number empty again. */
function Discount({ name, lowest, start }: { name: string; lowest: number; start?: Promo }) {
  const [kind, setKind] = useState<Kind>(start?.amount ? "amount" : "percent");
  const amount = kind === "amount";
  return (
    <>
      <fieldset><legend>Discount type</legend><div className="opts">{([["percent", "Percentage"], ["amount", "Fixed amount"]] as const).map(([key, words]) => <label key={key}><input type="radio" name="kind" value={key} checked={key === kind} onChange={() => setKind(key)} />{words}</label>)}</div></fieldset>
      <div style={{ maxWidth: 230 }}><label className="f" htmlFor={name} style={{ marginBottom: 4 }}>{amount ? "Amount off" : "Percentage off"}</label>
        <div className="unit">{amount && <span>₱</span>}<input key={kind} id={name} name="off" type="number" inputMode="numeric" step={1} min={1} max={amount ? Math.max(1, lowest - 1) : 99} required defaultValue={start?.[kind] ?? ""} aria-describedby={`${name}-help`} />{!amount && <span>%</span>}</div>
        <span id={`${name}-help`} className="small">{!amount ? "From 1 to 99" : lowest ? `Less than your lowest base price, ${peso(lowest)}` : "Add a service with a price first"}</span></div>
    </>
  );
}

export function Promos({ promos, lowest, action: to }: { promos: Promo[]; lowest: number; action: string }) {
  const today = dayKey();
  const looking = useContext(Looking);
  const make = useFetcher<typeof action>();
  const turn = useFetcher<typeof action>();
  const form = useRef<HTMLFormElement>(null);
  const [round, setRound] = useState(0);
  const [editing, setEditing] = useState<Promo | null>(null);
  const [edited, setEdited] = useState<Awaited<ReturnType<typeof action>>>();
  useEffect(() => { if (make.data?.notice) { form.current?.reset(); setRound((before) => before + 1); } }, [make.data]);
  // The box changes right away, while it is being saved.
  const isOn = (promo: Promo) => (turn.formData?.get("id") === promo.id ? turn.formData.get("on") === "1" : promo.active);
  const status = (promo: Promo) => promo.end_date < today ? "Ended" : promo.active && promo.start_date > today ? `Starts ${shortDay(promo.start_date)}` : (
    <label className="check" style={{ minHeight: 0 }}><input type="checkbox" aria-label={`${promo.code} is on`} checked={isOn(promo)} disabled={turn.state !== "idle"}
      onChange={(event) => turn.submit({ do: "turn", id: promo.id, on: event.target.checked ? "1" : "" }, { method: "post", action: to, preventScrollReset: true })} />{isOn(promo) ? "On" : "Off"}</label>
  );
  return (
    <>
      {turn.data?.error && <p className="err" role="alert">{turn.data.error}</p>}
      {promos.length === 0 ? <p>No promo codes yet.</p> : (
        <Scroll label="Promo codes"><table style={{ minWidth: 720 }}>
          <thead><tr><th>Code</th><th>Discount</th><th>Start date</th><th>End date</th><th>Status</th>{!looking && <th><span className="sr">Edit</span></th>}</tr></thead>
          <tbody>{promos.map((promo) => (
            <tr key={promo.id}><th scope="row">{promo.code}</th><td>{offText(promo)}</td><td>{shortDay(promo.start_date)}</td><td>{shortDay(promo.end_date)}</td><td>{status(promo)}</td>
              {!looking && <td><button type="button" className="alt" aria-label={`Edit ${promo.code}`} onClick={() => setEditing(promo)}>Edit</button></td>}</tr>
          ))}</tbody></table></Scroll>
      )}
      {!looking && <make.Form method="post" action={to} className="box stack" style={{ maxWidth: 640 }} ref={form}>
        <h2>Make a promo code</h2>
        <label className="f" style={{ maxWidth: 300 }}>Code customers will type<input name="code" required maxLength={20} pattern="[A-Za-z0-9]{3,20}" title="3 to 20 letters and numbers, no spaces" autoComplete="off" autoCapitalize="characters" /></label>
        <Discount key={round} name="new-off" lowest={lowest} />
        <div className="two"><label className="f">Start date<input name="start" type="date" required min={today} defaultValue={today} /></label><label className="f">End date<input name="end" type="date" required min={today} /></label></div>
        {make.data?.error && <p className="err" role="alert">{make.data.error}</p>}
        <div><button name="do" value="make" disabled={make.state !== "idle"}>Make code</button></div>
        <p className="muted">Customers can use the code when they book on these days. It lowers the price they pay online, not additional charges at the shop.</p>
      </make.Form>}
      {editing && <Edit promo={editing} lowest={lowest} to={to} close={() => setEditing(null)} done={(result) => { setEditing(null); setEdited(result); }} />}
      <Toast result={make.data} /><Toast result={turn.data} /><Toast result={edited} />
    </>
  );
}

function Edit({ promo, lowest, to, close, done }: { promo: Promo; lowest: number; to: string; close: () => void; done: (result: Awaited<ReturnType<typeof action>>) => void }) {
  const fetcher = useFetcher<typeof action>();
  const latest = useRef(done);
  latest.current = done;
  useEffect(() => { if (fetcher.data?.notice) latest.current(fetcher.data); }, [fetcher.data]);
  return (
    <Modal open onClose={close}>
      <fetcher.Form method="post" action={to} className="stack">
        <h2>Edit {promo.code}</h2><input type="hidden" name="id" value={promo.id} />
        <Discount name="edit-off" lowest={lowest} start={promo} />
        <div className="two"><label className="f">Start date<input name="start" type="date" required defaultValue={promo.start_date} /></label><label className="f">End date<input name="end" type="date" required defaultValue={promo.end_date} /></label></div>
        <p>Bookings already paid keep their price.</p>
        {fetcher.data?.error && <p className="err" role="alert">{fetcher.data.error}</p>}
        <div className="row"><button name="do" value="edit" disabled={fetcher.state !== "idle"}>Save</button><button type="button" className="link" onClick={close}>Close</button></div>
      </fetcher.Form>
    </Modal>
  );
}
