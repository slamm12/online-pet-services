import { useEffect, useMemo, useState } from "react";
import { useFetcher } from "react-router";
import type { action } from "../routes/settings";
import { Leaving, Toast } from "./settings-page";
import { Area, Field, Pick } from "./settings-forms";
import { clean, IDEAS, problem, TICK, YES_NO, type BookingForm as Data, type Question } from "./settings";
import { HELP_LENGTH } from "./labels";
import { useDraft } from "./trial-panel";
import { usePhone } from "./screen";
import { Modal } from "./ui";

const TYPES: Record<Question["type"], string> = { text: "Text", choice: "Radio buttons", list: "Drop-down list", size: "The weights", extras: "Your extras" };

/** What to type when the answer to these is Yes. */
const MORE: Record<string, string> = { sick: "What should the shop know?", touch: "Where?" };
/** One question as the customer sees it. */
export function Ask({ question: { id, question, type, options, required, help }, answer }: { question: Question; answer?: string }) {
  const name = `q-${id}`;
  const words = question + (required ? " *" : "");
  const under = help && <small className="help" id={`${name}-help`}>{help}</small>;
  const by = help ? `${name}-help` : undefined;
  const yes = answer?.startsWith("Yes, ") ? answer.slice(5) : "";
  if (type === "choice")
    return <fieldset aria-describedby={by}><legend>{words}</legend>{under}<div className="opts">{options?.map((option) => <label key={option}><input type="radio" name={name} value={option} required={required} defaultChecked={answer === option || (option === "Yes" && !!yes)} />{option}</label>)}</div>
      {MORE[id] && options?.includes("Yes") && <div className="more"><label className="f">{MORE[id]}<input name={`${name}-more`} maxLength={300} defaultValue={yes} /></label></div>}</fieldset>;
  if (type === "list")
    return <label className="f">{words}{under}<select name={name} aria-describedby={by} required={required} defaultValue={answer ?? ""}><option value="">Choose</option>{options?.map((option) => <option key={option}>{option}</option>)}</select></label>;
  return <label className="f">{words}{under}<input name={name} aria-describedby={by} required={required} maxLength={300} defaultValue={answer} /></label>;
}

export function BookingForm({ action: to, start }: { action: string; start: Data }) {
  const phone = usePhone();
  const fetcher = useFetcher<typeof action>();
  const [data, setData] = useState(start);
  const [savedAs, setSavedAs] = useState(start);
  const [sent, setSent] = useState<Data | null>(null);
  const [editing, setEditing] = useState<Question | null>(null);
  const [look, setLook] = useState<"terms" | Question | null>(null);
  const busy = fetcher.state !== "idle";
  const result = fetcher.data;
  useEffect(() => {
    if (busy || !sent || !result) return;
    if (result.notice) setSavedAs(sent);
    setSent(null);
  }, [busy, sent, result]);
  // While a question is being changed, the preview shows it too.
  const [trying, setTrying] = useState<Question | null>(null);
  const withIt = useMemo(() => (!editing || !trying ? data : { ...data, questions: data.questions.some((one) => one.id === trying.id) ? data.questions.map((one) => (one.id === trying.id ? trying : one)) : [...data.questions, trying] }), [data, editing, trying]);
  useDraft("form", withIt);
  const save = (next: Data) => { setSent(next); fetcher.submit({ data: JSON.stringify(next) }, { method: "post", action: to }); };
  const { questions } = data;
  const change = (id: string, part: Partial<Question>) => setData({ ...data, questions: questions.map((one) => (one.id === id ? { ...one, ...part } : one)) });
  const move = (index: number, by: number) => {
    const list = [...questions];
    [list[index], list[index + by]] = [list[index + by], list[index]];
    setData({ ...data, questions: list });
  };
  const fixed = (one: Question) => one.type === "size" || one.type === "extras";
  const ideas = IDEAS.filter((idea) => !questions.some((one) => one.id === idea.id));
  const show = (one: Question) => <label className="check"><input type="checkbox" aria-label={`Show: ${one.question}`} checked={!one.hidden} onChange={(event) => change(one.id, { hidden: !event.target.checked })} />Show</label>;
  const close = () => setLook(null);

  if (editing)
    return <EditQuestion show={setTrying} start={editing} isNew={!questions.some((one) => one.id === editing.id)} cancel={() => setEditing(null)} save={(question) => {
      const next = { ...data, questions: questions.some((one) => one.id === question.id) ? questions.map((one) => (one.id === question.id ? question : one)) : [...questions, question] };
      const wrong = problem.form(clean.form(next as never), { kg_big: 0, kg_max: null });
      if (wrong) return wrong;
      setData(next); setEditing(null); save(next);
    }} />;
  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); save(data); }}>
      <section className="stack">
        <div><h2>Questions while choosing a service</h2><p>Turn off what you do not need, or change the words.</p></div>
        <ul className="qlist">{questions.filter(fixed).map((one) => (
          <li key={one.id} className="qitem two-q">
            <div className="qname"><strong>{one.question}</strong><br /><span className="muted">{one.type === "size" ? one.hidden ? "Not asked. Each service has one price and one length." : "Customers pick a weight. It decides the price and how long the visit takes." : one.hidden ? "Not asked. Customers cannot add extras online." : "Customers pick from the extras in Services and prices."}</span></div>
            {show(one)}
            <div className="row"><button type="button" className="link" aria-label={`Edit: ${one.question}`} onClick={() => setEditing(one)}>Edit</button></div>
          </li>
        ))}</ul>
      </section>
      <section className="stack">
        <div className="row between"><div><h2>Questions about the pet</h2><p>Ask only what you need. “Must answer” means customers cannot continue without an answer. Untick “Show” to hide a question and keep it for later.</p></div>
          <div className="row"><button type="button" disabled={questions.length >= 22} onClick={() => setEditing({ id: `q${crypto.randomUUID().slice(0, 8)}`, question: "", type: "choice", options: ["", ""], required: false })}>Add a question</button></div></div>
        <ul className="qlist">{questions.map((one, i) => !fixed(one) && (
          <li key={one.id} className="qitem">
            <div className="qmove"><button type="button" className="alt" aria-label={`Move up: ${one.question}`} disabled={i === 0 || fixed(questions[i - 1])} onClick={() => move(i, -1)}>↑</button><button type="button" className="alt" aria-label={`Move down: ${one.question}`} disabled={i === questions.length - 1} onClick={() => move(i, 1)}>↓</button></div>
            <div className="qname"><strong>{one.question}</strong><br /><span className="muted">{one.help && <>{one.help}<br /></>}{TYPES[one.type]}{one.options?.length ? `: ${one.options.join(", ")}` : ""}</span></div>
            <label className="check"><input type="checkbox" aria-label={`Must answer: ${one.question}`} checked={one.required} onChange={(event) => change(one.id, { required: event.target.checked })} />Must answer</label>
            {show(one)}
            <div className="row"><button type="button" className="link" aria-label={`Edit: ${one.question}`} onClick={() => setEditing(one)}>Edit</button><button type="button" className="link" aria-label={`Delete: ${one.question}`} onClick={() => setLook(one)}>Delete</button></div>
          </li>
        ))}</ul>
        {ideas.length > 0 && <div className="stack tight"><strong>Add a common question</strong><div className="row">{ideas.map((one) => <button key={one.id} type="button" className="alt" onClick={() => setData({ ...data, questions: [...questions, one] })}>+ {one.question}</button>)}</div></div>}
        <p><strong>We always ask for</strong> the name, email and mobile number, and the pet's name, type, breed, gender and age.</p>
      </section>
      <section className="stack" style={{ maxWidth: phone ? undefined : 760 }}><h2>Terms and conditions</h2>
        <Area label="Optional. Customers agree to these before they pay." maxLength={8000} style={{ minHeight: 170 }} value={data.terms} change={(terms) => setData({ ...data, terms })} />
        <p>Every shop also follows these: a full refund if you cancel, a new time or refund in an emergency, and the customer's OK before additional charges.</p>
        {data.terms && <div><button type="button" className="alt" onClick={() => setLook("terms")}>See what customers see</button></div>}
        <h2>The box customers tick</h2>
        <Area label="Words beside the box" rows={2} maxLength={300} value={data.tick || TICK} change={(tick) => setData({ ...data, tick })} />
        <p>Customers must tick it before they pay. It links to your terms and conditions.</p></section>
      {result?.error && <p className="err" role="alert">{result.error}</p>}
      <div><button disabled={busy}>Save</button></div>
      <Toast result={result} />
      <Leaving changed={!busy && JSON.stringify(data) !== JSON.stringify(savedAs)} />
      <Modal open={look !== null} onClose={close}>
        {look === "terms" ? <div className="stack"><h2>Terms and conditions</h2><p className="pre">{data.terms}</p><div><button type="button" onClick={close}>Close</button></div></div>
          : look && <div className="stack"><h2>Delete this question?</h2><p>{look.question}</p><p>Answers in earlier bookings stay. To only hide it, uncheck Show.</p>
            <div className="row"><button type="button" onClick={() => { setData({ ...data, questions: questions.filter((one) => one.id !== look.id) }); close(); }}>Delete</button><button type="button" className="alt" onClick={close}>Keep it</button></div><p className="muted">Press Save on the page to finish.</p></div>}
      </Modal>
    </form>
  );
}

function EditQuestion({ show, start, isNew, cancel, save }: { show: (question: Question | null) => void; start: Question; isNew: boolean; cancel: () => void; save: (question: Question) => string | false | undefined | void }) {
  const [question, setQuestion] = useState(start);
  const [error, setError] = useState("");
  useEffect(() => { show({ ...question, question: question.question || "Your question" }); return () => show(null); }, [question, show]);
  const set = (part: Partial<Question>) => setQuestion({ ...question, ...part });
  const options = question.options ?? ["", ""];
  const service = question.type === "size" || question.type === "extras";
  const fixed = YES_NO.includes(question.id);
  return (
    <div className="cols">
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(save({ ...question, options: question.type === "text" || service ? undefined : options.map((one) => one.trim()).filter(Boolean) }) || ""); }}>
        <h2>{isNew ? "Add a question" : "Change a question"}</h2>
        <Field label="Question *" required maxLength={120} autoComplete="off" autoFocus value={question.question} change={(words) => set({ question: words })} />
        <Field label="Help text, optional" help="Customers see this under the question." maxLength={HELP_LENGTH} autoComplete="off" placeholder={question.type === "size" ? "A guess is fine. We check at the shop." : "A short explanation under the question"} value={question.help ?? ""} change={(help) => set({ help })} />
        {service ? <p className="soft">You can change the words. The choices come from Services and prices.</p> : fixed ? <p className="soft">The answers stay Yes and No, because your booking rules use them.</p> : (
          <>
            <Pick label="Answer type *" name="type" options={Object.entries(TYPES).slice(0, 3)} value={question.type} change={(type) => set({ type: type as Question["type"] })} />
            {question.type !== "text" && (
              <><div className="stack tight"><strong>Choices</strong>{options.map((one, i) => (
                <div key={i} className="qch"><Field label={`Choice ${i + 1}`} maxLength={60} value={one} change={(words) => set({ options: options.map((other, j) => (j === i ? words : other)) })} />
                  <button type="button" className="alt" aria-label={`Remove choice ${i + 1}`} disabled={options.length <= 2} onClick={() => set({ options: options.filter((_, j) => j !== i) })}>Remove</button></div>
              ))}</div><div><button type="button" className="alt" disabled={options.length >= 12} onClick={() => set({ options: [...options, ""] })}>Add a choice</button></div></>
            )}
          </>
        )}
        {!service && <label className="check"><input type="checkbox" checked={question.required} onChange={(event) => set({ required: event.target.checked })} />Customers must answer this</label>}
        {error && <p className="err" role="alert">{error}</p>}
        <div className="row"><button>Save question</button><button type="button" className="alt" onClick={cancel}>Cancel</button></div>
      </form>
      {!service && <section className="stack"><h2>What customers see</h2>
        <div className="box" key={JSON.stringify(question)}><Ask question={{ ...question, id: "preview", question: question.question || "Your question", options: options.filter(Boolean), required: false }} /></div>
        <div><strong>The three answer types</strong><ul><li>Text: customers type the answer.</li><li>Radio buttons: all choices show, and customers pick one.</li><li>Drop-down list: customers press it to see the choices.</li></ul></div></section>}
    </div>
  );
}
