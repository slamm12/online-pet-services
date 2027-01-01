import { useEffect, useRef } from "react";
import { Form, useNavigation } from "react-router";
import { shortWhen } from "./format";

export type Said = { id: string; from_us: boolean; words: string; at: string };

/** A conversation between a shop and the administrator, with the box to write in under it. */
export function Chat({ messages, us, them, error, start = "" }: { messages: Said[]; us: boolean; them: string; error?: string | null; start?: string }) {
  const busy = useNavigation().state !== "idle";
  const form = useRef<HTMLFormElement>(null);
  const count = useRef(messages.length);
  // Empty the box only after the message is really in the list.
  useEffect(() => {
    if (messages.length > count.current) form.current?.reset();
    count.current = messages.length;
  }, [messages.length]);
  return (
    <>
      <div className="chat" aria-live="polite">
        {messages.length === 0 && <p className="muted">No messages yet.</p>}
        {messages.map((one) => (
          <div key={one.id} className={`bub ${one.from_us === us ? "me" : ""}`}>
            <strong>{one.from_us === us ? "You" : us ? them : <span className="brand" />}</strong> <span className="small muted">{shortWhen(one.at)}</span><p className="pre">{one.words}</p>
          </div>
        ))}
      </div>
      <Form method="post" className="stack" ref={form} preventScrollReset>
        <label className="f">Your message<textarea name="words" required maxLength={2000} rows={4} defaultValue={start} /></label>
        {error && <p className="err" role="alert">{error}</p>}
        <div><button disabled={busy}>Send</button></div>
      </Form>
    </>
  );
}
