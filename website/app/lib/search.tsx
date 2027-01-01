import { useEffect, useRef } from "react";
import { Link, useSearchParams, useSubmit } from "react-router";

/** A search form whose answers are in the page's address, so Back and Reload keep them. It searches while typing. */
export function useSearch() {
  const form = useRef<HTMLFormElement>(null);
  const [params] = useSearchParams();
  const submit = useSubmit();
  const timer = useRef(0);
  // After Clear, Back or Next, the boxes show what the address says.
  useEffect(() => {
    for (const box of form.current?.elements ?? []) {
      const field = box as HTMLInputElement;
      if (field.name && field !== document.activeElement) field.value = params.get(field.name) ?? "";
    }
  }, [params]);
  const send = () => { clearTimeout(timer.current); if (form.current) submit(form.current, { replace: true, preventScrollReset: true }); };
  return {
    params, form, send,
    onChange: (event: React.FormEvent) => { clearTimeout(timer.current); timer.current = window.setTimeout(send, (event.target as HTMLElement).tagName === "SELECT" ? 0 : 300); },
    /** The same page with some answers changed. Empty ones are left out. */
    to: (change: Record<string, string>) => {
      const next = new URLSearchParams(params);
      Object.entries(change).forEach(([name, value]) => (value ? next.set(name, value) : next.delete(name)));
      return `?${next}`;
    },
  };
}

export const PAGE = 10;
/** Previous and Next under a list. */
export function Pages({ page, total, to, children }: { page: number; total: number; to: (change: Record<string, string>) => string; children: React.ReactNode }) {
  const more = (page + 1) * PAGE < total;
  const button = (on: boolean, target: number, words: string) => on ? <Link className="btn alt" to={to({ page: target ? String(target) : "" })} preventScrollReset>{words}</Link> : <button type="button" className="alt" disabled>{words}</button>;
  return (
    <div className="row between"><span role="status">{children}</span>{(page > 0 || more) && <div className="row">{button(page > 0, page - 1, "Previous")}{button(more, page + 1, "Next")}</div>}</div>
  );
}
export const showing = (page: number, total: number) => `Showing ${page * PAGE + 1} to ${Math.min((page + 1) * PAGE, total)} of ${total}`;
export const pageOf = (params: URLSearchParams) => Math.min(Math.max(0, Math.trunc(Number(params.get("page"))) || 0), 1e6);
