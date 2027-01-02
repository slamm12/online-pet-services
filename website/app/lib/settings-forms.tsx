import { useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Link, useFetcher } from "react-router";
import type { action } from "../routes/settings";
import { addDays, dayKey, lengthText } from "./format";
import { SAMPLES } from "./samples";
import { DAYS, MAX_PHOTOS, type Branch as BranchData, type Business as BusinessData, type ExtraService, type Rules as RulesData, type Service, type Services as ServicesData } from "./settings";
import { shrink } from "./picture";
import { RichArea } from "./rich";
import { usePhone } from "./screen";
import { LABELS } from "./labels";
import { BORDERS, FONTS, fontOf, sizeOf, type Look, colorWarning, readable } from "./theme";
import { ThemePicker } from "./theme-picker";
import { Looking } from "./ui";

export type Edit<T> = { data: T; set: (part: Partial<T>) => void; action: string };

type Text = { label: string; value: string; change: (value: string) => void; /** One plain line that says what this does, only where the label can confuse. */ help?: string };
/** Puts the help line under a field, and connects it for people who listen to the page. */
function Helped({ help, children }: { help?: string; children: (id?: string) => ReactNode }) {
  const id = useId();
  return help ? <div>{children(id)}<small id={id} className="help">{help}</small></div> : children();
}
export const Field = ({ label, value, change, help, ...rest }: Text & Omit<ComponentProps<"input">, "value">) => <Helped help={help}>{(id) => <label className="f">{label}<input aria-describedby={id} {...rest} value={value} onChange={(event) => change(event.target.value)} /></label>}</Helped>;
export const Area = ({ label, value, change, help, ...rest }: Text & Omit<ComponentProps<"textarea">, "value">) => <Helped help={help}>{(id) => <label className="f">{label}<textarea aria-describedby={id} {...rest} value={value} onChange={(event) => change(event.target.value)} /></label>}</Helped>;
/** A whole number. It may be empty while typing. */
export function Num({ label, value, change, help, ...rest }: { label: string; help?: string; value: number | null; change: (value: number) => void } & Omit<ComponentProps<"input">, "value">) {
  const [typed, setTyped] = useState<string | null>(null);
  return <Helped help={help}>{(id) => <label className="f">{label}<input aria-describedby={id} type="number" min={0} max={1000000} required {...rest} value={typed ?? value ?? ""} onBlur={() => setTyped(null)} onChange={(event) => { setTyped(event.target.value); change(Number(event.target.value)); }} /></label>}</Helped>;
}
export const Pick = ({ label, name, options, value, change, help }: Text & { name: string; options: [string, string][] }) => (
  <Helped help={help}>{(id) => <fieldset aria-describedby={id}><legend>{label}</legend><div className="opts">{options.map(([key, words]) => <label key={key}><input type="radio" name={name} value={key} checked={key === value} onChange={() => change(key)} />{words}</label>)}</div></fieldset>}</Helped>
);

function AddPicture({ label, longest, action: to, add }: { label: string; longest: number; action: string; add: (path: string) => void }) {
  const fetcher = useFetcher<typeof action>();
  const [error, setError] = useState("");
  const latest = useRef(add);
  latest.current = add;
  useEffect(() => { if (fetcher.data?.picture) latest.current(fetcher.data.picture); }, [fetcher.data]);
  const choose = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    const small = await shrink(file, longest);
    input.value = "";
    if (!small) return setError("That file is not a picture we can open.");
    const form = new FormData();
    form.set("picture", small, "picture.jpg");
    fetcher.submit(form, { method: "post", action: to, encType: "multipart/form-data" });
  };
  const wrong = error || fetcher.data?.error;
  if (useContext(Looking)) return label === "Logo" ? <p><strong>{label}</strong><br />None yet.</p> : null;
  return (
    <div><label className="f">{label}<input type="file" accept="image/*" disabled={fetcher.state !== "idle"} onChange={(event) => choose(event.target)} /></label>
      <p role="status">{fetcher.state !== "idle" && "Adding the picture…"}</p>{wrong && <p className="err" role="alert">{wrong}</p>}</div>
  );
}
const Picture = ({ src, alt, remove }: { src: string; alt: string; remove: () => void }) => <span><img className="pic" src={src} alt={alt} /><br /><button type="button" className="link" aria-label={`Remove ${alt}`} onClick={remove}>Remove</button></span>;

const COLOR_NAMES = [["button_color", "Buttons"], ["button_text", "Button text"], ["page_color", "Page background"], ["text_color", "Page text"]] as const;
export function Business({ data, set, action, pictures, slug }: Edit<BusinessData> & { pictures: string; slug: string }) {
  const accent = data.accent_color;
  // Turning the accent off and on again brings the same color back.
  const [last, setLast] = useState(accent || "#f2b705");
  const look = data.theme;
  const restyle = (part: Partial<Look>) => set({ theme: { ...look, ...part } });
  const [edge, setEdge] = useState(look.border_color || "#b3b3b3");
  const line = look.border_color || `color-mix(in srgb,${readable(data.text_color, data.page_color)} 32%,${data.page_color})`;
  return (
    <div className="cols">
      <section className="stack"><h2>Your shop</h2>
        <Field label="Shop name *" required maxLength={80} value={data.name} change={(name) => set({ name })} />
        <div><RichArea label="About your shop" maxLength={2000} value={data.description} change={(description) => set({ description })} /><small className="help">Customers read this under “{data.labels.about || LABELS.about}” on your booking page.</small></div>
        {data.logo ? <div><strong>Logo</strong><div className="row"><Picture src={pictures + data.logo} alt="the logo" remove={() => set({ logo: "" })} /></div></div> : <AddPicture label="Logo" longest={400} action={action} add={(logo) => set({ logo })} />}
        <small className="help">Shows at the top of your booking page, and as the small picture on the browser tab.</small>
        <h2>Headings on your booking page</h2>
        <p>These are the titles customers see. Use your own words, or leave one empty to use the usual title.</p>
        <div className="two w">{(Object.entries(LABELS) as [keyof typeof LABELS, string][]).map(([key, usual]) => <Field key={key} label={key === "button" ? "Booking button" : usual} maxLength={40} placeholder={usual} value={data.labels[key]} change={(words) => set({ labels: { ...data.labels, [key]: words } })} />)}</div>
      </section>
      <section className="stack"><h2>Theme colors</h2>
        <ThemePicker data={data} slug={slug} use={(colors) => set({ ...colors, theme: { ...look, border_color: "" } })} />
        <strong>Or choose your own</strong>
        <div className="colors">{COLOR_NAMES.map(([name, label]) => <Field key={name} type="color" label={label} value={data[name]} change={(color) => set({ [name]: color })} />)}</div>
        <label className="check"><input type="checkbox" checked={!!accent} onChange={(event) => set({ accent_color: event.target.checked ? last : "" })} />Add an accent color (optional)</label>
        {accent && <><div className="colors"><Field type="color" label="Accent" value={accent} change={(color) => { setLast(color); set({ accent_color: color }); }} /></div>
          <p>A second color for small touches, like the short lines under your headings. Buttons keep their own color.</p></>}
        <div><h3>Borders</h3><small className="help">The lines around buttons, boxes and the calendar.</small></div>
        <div className="looks">
          <label className="f">Border size<select value={look.border_size} onChange={(event) => restyle({ border_size: event.target.value })}>{Object.entries(BORDERS).map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}</select></label>
          {look.border_color && <Field type="color" label="Border color" value={look.border_color} change={(color) => { setEdge(color); restyle({ border_color: color }); }} />}
        </div>
        <label className="check"><input type="checkbox" checked={!!look.border_color} onChange={(event) => restyle({ border_color: event.target.checked ? edge : "" })} />Choose my own border color</label>
        <h3 id="font">Font</h3>
        <div className="fonts" role="group" aria-labelledby="font">{Object.entries(FONTS).map(([key, [name, family]]) => <button key={key} type="button" aria-pressed={look.font === key} style={{ fontFamily: family }} onClick={() => restyle({ font: key })}><b>{name}</b>₱700, 9 AM</button>)}</div>
        <div className="preview" style={{ background: data.page_color, color: readable(data.text_color, data.page_color), fontFamily: fontOf(look) }}><strong style={accent ? { borderBottom: `4px solid ${accent}` } : undefined}>Preview: Full groom</strong>
          <b>₱700</b>
          <div className="bx" style={{ border: `${sizeOf(look)} solid ${line}` }}>Bath and dry, 45 minutes</div>
          <span style={{ background: data.button_color, color: readable(data.button_text, data.button_color) }}>Choose a time</span></div>
        <p className="err" role="status">{colorWarning(data)}</p>
      </section>
    </div>
  );
}

const clockOf = (minute: number) => (minute >= 1440 ? "23:59" : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
const minuteFrom = (time: string) => (time === "23:59" ? 1440 : Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
const Time = ({ label, value, change }: { label: string; value: number; change: (minute: number) => void }) =>
  <input type="time" required aria-label={label} value={clockOf(value)} style={{ width: 125 }} onChange={(event) => event.target.value && change(minuteFrom(event.target.value))} />;

export function Branch({ data, set, action, pictures, slug, calendar }: Edit<BranchData> & { pictures: string; slug: string; calendar: string | null }) {
  const phone = usePhone();
  const hoursOf = (day: number, hours: [number, number] | null) => set({ hours: data.hours.map((one, i) => (i === day ? hours : one)) });
  // What a closed day had before, so ticking it again brings its times back.
  const before = useRef<[number, number][]>([]);
  const special = (index: number, part: Partial<BranchData["special"][number]>) => set({ special: data.special.map((one, i) => (i === index ? { ...one, ...part } : one)) });
  const addDay = () => {
    let day = addDays(dayKey(), 1);
    while (data.special.some((one) => one.start_date <= day && day <= one.end_date)) day = addDays(day, 1);
    set({ special: [...data.special, { start_date: day, end_date: day, opens: null, closes: null }] });
  };
  return (
    <div className="cols">
      <section className="stack"><h2>Branch details</h2>
        <Field label="Branch name *" required maxLength={60} value={data.name} change={(name) => set({ name })} />
        <Field label="Address *" required maxLength={200} value={data.address} change={(address) => set({ address })} />
        <Field label="Google Maps link" type="url" placeholder="https://" maxLength={500} value={data.map_url} change={(map_url) => set({ map_url })} help="Find your shop in Google Maps, press Share, then Copy link, and paste it here. If this is empty, we use your address." />
        <div className="two w"><Field label="Phone number *" type="tel" required maxLength={40} value={data.phone} change={(phone) => set({ phone })} /><Field label="Facebook page" maxLength={200} value={data.facebook} change={(facebook) => set({ facebook })} /></div>
        <Field label="Email for notifications *" type="email" required maxLength={254} value={data.notice_email} change={(notice_email) => set({ notice_email })} help="We write to you here about new online bookings, reschedules and refunds. It is not shown on your booking page." />
        <Area label="Good to know, such as parking" rows={4} maxLength={1000} value={data.info} change={(info) => set({ info })} help="Shows on your booking page, under the words about your shop." />
        <div className="stack tight"><strong>Photos</strong><p>You can add up to {MAX_PHOTOS}. They take turns at the top of your booking page. We make big photos smaller for you, and wide photos look best.{data.photos.length === 0 && SAMPLES[slug] && " Example photos show until you add your own."}</p>
          {data.photos.length > 0 && <div className="row">{data.photos.map((photo, i) => <Picture key={photo} src={pictures + photo} alt={`photo ${i + 1}`} remove={() => set({ photos: data.photos.filter((one) => one !== photo) })} />)}</div>}
          {data.photos.length < MAX_PHOTOS && <AddPicture label="Add a photo" longest={1440} action={action} add={(photo) => set({ photos: [...data.photos, photo] })} />}</div>
      </section>
      <section className="stack"><div><h2>Open hours *</h2><p>Customers can only book inside these hours. Untick a day when you are closed.</p></div>
        {[1, 2, 3, 4, 5, 6, 0].map((day) => {
          const hours = data.hours[day];
          return (
            <div key={day} className="row" style={{ gap: 8, minHeight: 46 }}>
              <label className="check" style={{ width: phone ? "100%" : 125 }}><input type="checkbox" checked={!!hours} onChange={(event) => { if (hours) before.current[day] = hours; hoursOf(day, event.target.checked ? before.current[day] ?? [540, 1020] : null); }} />{DAYS[day]}</label>
              {hours ? <><Time label={`${DAYS[day]} opens`} value={hours[0]} change={(opens) => hoursOf(day, [opens, hours[1]])} /><Time label={`${DAYS[day]} closes`} value={hours[1]} change={(closes) => hoursOf(day, [hours[0], closes])} /></> : <span className="muted">Closed</span>}
            </div>
          );
        })}
        <label className="check"><input type="checkbox" checked={data.lunch} onChange={(event) => set({ lunch: event.target.checked })} />Close for lunch, 12 PM to 1 PM</label>
        <p>For other breaks, use {calendar ? <Link to={calendar}>Block time</Link> : "Block time"} on the calendar and repeat it every day.</p>
        <div><h2>Holidays and special days</h2><p>On these dates, we use what you choose here instead of your usual open hours.</p></div>
        {data.special.length === 0 && <p className="muted">None yet.</p>}
        {data.special.map((one, i) => (
          <div key={i} className="box stack" style={{ gap: 12 }}>
            <div className="two">
              <Field label="Start date" type="date" required value={one.start_date} change={(start_date) => special(i, { start_date, ...(one.end_date < start_date || one.end_date === one.start_date ? { end_date: start_date } : {}) })} />
              <Field label="End date" type="date" required min={one.start_date} value={one.end_date} change={(end_date) => special(i, { end_date })} />
            </div>
            <label className="f">On these days<select value={one.opens === null ? "closed" : "open"} onChange={(event) => special(i, event.target.value === "open" ? { opens: 540, closes: 900 } : { opens: null, closes: null })}><option value="closed">Closed all day</option><option value="open">Special hours</option></select></label>
            {one.opens !== null && <div className="two"><label className="f">Opens<Time label="Opens" value={one.opens} change={(opens) => special(i, { opens })} /></label><label className="f">Closes<Time label="Closes" value={one.closes!} change={(closes) => special(i, { closes })} /></label></div>}
            <div><button type="button" className="link" onClick={() => set({ special: data.special.filter((_, j) => j !== i) })}>Remove</button></div>
          </div>
        ))}
        <div><button type="button" className="alt" onClick={addDay}>Add days</button></div>
        <p><strong>Booking link</strong><br /><Link to={`/book?shop=${slug}`} style={{ overflowWrap: "anywhere" }}>/book?shop={slug}</Link><small className="help">This is the page where customers book. To copy the full link, go to Branches and press Copy link.</small></p>
      </section>
    </div>
  );
}

const LENGTHS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const four = { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))" };
const NEW_SERVICE: Service = { id: null, name: "", description: "", minutes: 60, price_small: 0, price_big: 0, price_xl: 0, knots_some: 0, knots_heavy: 0, hidden: false };
export function Services({ data, set, others, sizes }: Edit<ServicesData> & { /** Whether the booking form asks for the weight. */ sizes: boolean; others: { id: string; name: string; services: Service[] }[] }) {
  const [note, setNote] = useState("");
  const service = (index: number, part: Partial<Service>) => set({ services: data.services.map((one, i) => (i === index ? { ...one, ...part } : one)) });
  const extra = (index: number, part: Partial<ExtraService>) => set({ extras: data.extras.map((one, i) => (i === index ? { ...one, ...part } : one)) });
  const copy = (from: (typeof others)[number]) => {
    const names = data.services.map((one) => one.name.toLowerCase());
    const more = from.services.filter((one) => !names.includes(one.name.toLowerCase())).map((one) => ({ ...one, id: null }));
    set({ services: [...data.services, ...more] });
    setNote(more.length ? `Copied ${more.length} new ${more.length === 1 ? "service" : "services"}. Press Save to keep this.` : "This branch already has all of those services.");
  };
  const price = (label: string, one: Service, i: number, name: "price_small" | "price_big" | "price_xl" | "knots_some" | "knots_heavy") => <Num label={label} value={one[name]} change={(value) => service(i, { [name]: value })} />;
  return (
    <>
      <div className="soft stack tight"><strong>How your prices work</strong><ul>
        <li>Online, customers pay only {sizes ? "the small (base) price" : "the price of the service"} and any extras.</li>
        <li>{sizes ? "For a bigger pet or knots, they pay the difference" : "For knots, they pay the added price"} at the shop, after you check the pet and they say yes.</li>
        <li>“How long” is the time for {sizes ? "a small pet" : "one pet"}. {sizes ? "Add more time for bigger pets and knots" : "Add more time for knots"} under “Extra minutes”.</li>
        <li>To hide a service for now, untick “Show on the booking page”. You do not need to remove it.</li></ul></div>
      {data.services.map((one, i) => (
        <section key={one.id ?? `new-${i}`} className="box stack" aria-label={one.name || "New service"}>
          <div className="two w">
            <Field label="Service name *" required maxLength={80} value={one.name} change={(name) => service(i, { name })} />
            <label className="f">How long *<select value={one.minutes} onChange={(event) => service(i, { minutes: Number(event.target.value) })}>{[...new Set([...LENGTHS, one.minutes])].sort((a, b) => a - b).map((minutes) => <option key={minutes} value={minutes}>{lengthText(minutes)}</option>)}</select></label>
          </div>
          <RichArea label="What is included" maxLength={500} value={one.description} change={(description) => service(i, { description })} />
          <div style={four}>{sizes ? <>{price("Small (base) *", one, i, "price_small")}{price("Big *", one, i, "price_big")}{price("Very big *", one, i, "price_xl")}</>
            : <Num label="Price *" value={one.price_small} change={(value) => service(i, { price_small: value, price_big: Math.max(value, one.price_big), price_xl: Math.max(value, one.price_big, one.price_xl) })} />}{price("Add for some knots", one, i, "knots_some")}{price("Add for heavy knots", one, i, "knots_heavy")}</div>
          <div className="row between"><label className="check"><input type="checkbox" checked={!one.hidden} onChange={(event) => service(i, { hidden: !event.target.checked })} />Show on the booking page</label>
            <button type="button" className="link" aria-label={`Remove this service${one.name && `: ${one.name}`}`} onClick={() => set({ services: data.services.filter((_, j) => j !== i) })}>Remove this service</button></div>
        </section>
      ))}
      <div className="row"><button type="button" className="alt" onClick={() => set({ services: [...data.services, NEW_SERVICE] })}>Add a service</button>{others.map((one) => <button key={one.id} type="button" className="alt" onClick={() => copy(one)}>Copy from {one.name}</button>)}</div>
      {note && <p role="status">{note}</p>}
      {!sizes && <p className="soft"><strong>One price and one length for each service.</strong> Your booking form does not ask for the weight, so every pet pays the same base price. To price by size, turn that question on in Settings, Booking form.</p>}
      {sizes && <><h2>Pet sizes *</h2><p>These weights decide which price a pet gets. Any pet heavier than Big is Very big.</p>
      <div className="two" style={{ maxWidth: 480 }}><Num label="Small, up to (kg)" min={1} max={200} value={data.kg_small} change={(kg_small) => set({ kg_small })} /><Num label="Big, up to (kg)" min={1} max={200} value={data.kg_big} change={(kg_big) => set({ kg_big })} /></div>
      </>}
      <div><h2>Extra minutes for</h2><p>We add these to the time of the service, so your calendar does not get too full.</p></div>
      <div style={{ ...four, maxWidth: 640 }}>{sizes && <><Num label="Big" max={600} value={data.big_minutes} change={(big_minutes) => set({ big_minutes })} /><Num label="Very big" max={600} value={data.xl_minutes} change={(xl_minutes) => set({ xl_minutes })} /></>}<Num label="Some knots" max={600} value={data.some_minutes} change={(some_minutes) => set({ some_minutes })} /><Num label="Heavy knots" max={600} value={data.heavy_minutes} change={(heavy_minutes) => set({ heavy_minutes })} /></div>
      <p className="muted">You check knots at the shop, so they make a visit longer only at check-in.</p>
      <h2>Extras</h2><p>Small things customers can add to any service, like teeth cleaning. They pay for these online too.</p>
      {data.extras.length === 0 && <p className="muted">None yet.</p>}
      {data.extras.map((one, i) => (
        <div key={one.id ?? `new-${i}`} className="box row" style={{ alignItems: "end" }}>
          <div style={{ flex: "2 1 200px" }}><Field label="Name" required maxLength={80} value={one.name} change={(name) => extra(i, { name })} /></div>
          <div style={{ flex: "1 1 110px" }}><Num label="Price (₱)" value={one.price} change={(price) => extra(i, { price })} /></div><div style={{ flex: "1 1 110px" }}><Num label="Minutes" max={720} value={one.minutes} change={(minutes) => extra(i, { minutes })} /></div>
          <button type="button" className="link" aria-label={`Remove ${one.name || "this extra"}`} onClick={() => set({ extras: data.extras.filter((_, j) => j !== i) })}>Remove</button>
        </div>
      ))}
      <div><button type="button" className="alt" onClick={() => set({ extras: [...data.extras, { id: null, name: "", price: 0, minutes: 15 }] })}>Add an extra</button></div>
    </>
  );
}

export function Rules({ data, set, asks }: Edit<RulesData> & { asks: { size: boolean; bite: boolean } }) {
  const off = (what: string) => <p className="soft">Your booking form does not ask {what}, so this rule is not used. You can add the question in Settings, Booking form.</p>;
  const side = (children: ReactNode) => <div className="two">{children}</div>;
  return (
    <div className="cols">
      <section className="stack"><h2>Before the customer pays</h2>
        <Area label="Booking disclaimer, customers agree to this *" required maxLength={1000} style={{ minHeight: 150 }} value={data.disclaimer} change={(disclaimer) => set({ disclaimer })} help="Use this for what every customer must know, such as additional charges or coming late." />
        <Pick label="Pets you groom *" name="accepts" options={[["dogs", "Dogs"], ["cats", "Cats"], ["both", "Both"]]} value={data.accepts} change={(accepts) => set({ accepts })} />
        <Field label="Message in your emails to customers" maxLength={300} value={data.email_message} change={(email_message) => set({ email_message })} help="We add this to the emails about their visit. For example: Please come 10 minutes early." />
        <div><h2>Customers must call you first if</h2><p>They cannot book these pets online. We show them your phone number instead.</p></div>
        {!asks.size && off("for the weight")}
        <div style={{ maxWidth: 260 }}><Num label="The pet is heavier than (kg), or leave empty" required={false} min={1} max={200} value={data.kg_max || null} change={(kg_max) => set({ kg_max: kg_max || null })} /></div>
        {!asks.bite && off("about biting")}
        <Pick label="The pet has bitten someone" name="biters" options={[["no", "Must call"], ["yes", "Can book online"]]} value={data.allow_biters ? "yes" : "no"} change={(value) => set({ allow_biters: value === "yes" })} />
      </section>
      <section className="stack"><h2>Booking times</h2><p>Customers can start every 30 minutes, and finish before your break and closing time.</p>
        <Num label="How many pets at once? *" min={1} max={50} value={data.capacity} change={(capacity) => set({ capacity })} help="How many pets you can groom at the same time. With 2, two customers can book the same time." />
        <Num label="Clean-up after a pet (minutes)" max={120} value={data.clean_minutes} change={(clean_minutes) => set({ clean_minutes })} help="We keep this time free after each visit, before the next pet." />
        {side(<><Num label="Minimum notice (hours) *" max={720} value={data.lead_hours} change={(lead_hours) => set({ lead_hours })} help="With 2, a 3 PM time can be booked until 1 PM." /><Num label="Book up to (days ahead) *" min={1} max={120} value={data.ahead_days} change={(ahead_days) => set({ ahead_days })} help="With 30, customers can book any day in the next 30 days." /></>)}
        <Pick label="When a customer wants a new time *" name="moves" options={[["auto", "Accept automatically"], ["approve", "Ask me first"]]} value={data.moves} change={(moves) => set({ moves })} help="With “Ask me first”, you answer on the Requests page. The customer keeps the old time until you accept." />
        <Num label="Reschedule cutoff (hours before) *" max={720} value={data.cutoff_hours} change={(cutoff_hours) => set({ cutoff_hours })} help="With 24, customers can change their time until 24 hours before the visit. After that, they must call you." />
      </section>
    </div>
  );
}
