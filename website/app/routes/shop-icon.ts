import type { Route } from "./+types/shop-icon";
import { pictureUrl } from "../server/settings";

/** A shop's logo as the small picture on the browser's tab. A wide or tall logo is shown whole, in the middle of a square. */
export async function loader({ params }: Route.LoaderArgs) {
  const path = `${params.shop}/${params.file}`;
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(path)) throw new Response("Not found", { status: 404 });
  const picture = await fetch(pictureUrl(path));
  if (!picture.ok) throw new Response("Not found", { status: 404 });
  const bytes = new Uint8Array(await picture.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><image width="64" height="64" href="data:image/jpeg;base64,${btoa(text)}"/></svg>`, {
    // A new logo gets a new address, so this one never changes.
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable", "Content-Security-Policy": "default-src 'none'; img-src data:", "X-Content-Type-Options": "nosniff" },
  });
}
