import { useEffect, useRef } from "react";

/**
 * The booking page inside Settings, where the owner sees changes that are not saved yet and can try a booking.
 * The page is empty: it has no loader and no action, and asks nobody for data. Settings sends it what to show, and
 * lib/trial.tsx plays the server's part inside the browser. So nothing in it can reach the database, a payment or an email.
 */
export default function Try() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let end: (() => void) | undefined, gone = false;
    void import("../lib/trial").then(({ startTrial }) => { if (!gone) end = startTrial(box.current!); });
    return () => { gone = true; end?.(); };
  }, []);
  return <><title>Trial booking</title><div ref={box} /></>;
}
