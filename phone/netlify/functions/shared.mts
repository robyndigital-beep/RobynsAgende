import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
// Holds one scrambled copy per pairing. It cannot be read here: the key never leaves the person's own devices.
const MAX = 3_000_000;
export default async (req: Request, context: Context) => {
  const place = context.params.place;
  if (!/^[a-f0-9]{64}$/.test(place)) return new Response(null, { status: 400 });
  const store = getStore({ name: "planners", consistency: "strong", region: "eu-central-1" });
  const have = req.headers.get("x-have") || "", none = { "cache-control": "no-store" };
  if (req.method === "GET") {
    const r = await store.getWithMetadata(place, { type: "arrayBuffer", ...(have ? { etag: have } : {}) });
    if (!r) return new Response(null, { status: 404, headers: none });
    if (have && r.etag === have) return new Response(null, { status: 204, headers: none });
    return new Response(r.data, { headers: { ...none, "x-tag": r.etag || "", "content-type": "application/octet-stream" } });
  }
  if (req.method === "DELETE") { await store.delete(place); return new Response(null, { status: 204 }); }
  const body = await req.arrayBuffer();
  if (body.byteLength < 28 || body.byteLength > MAX) return new Response(null, { status: 413 });
  const r = await store.set(place, body, have && have !== "none" ? { onlyIfMatch: have } : { onlyIfNew: true });
  if (!r.modified) return new Response(null, { status: 409, headers: none });
  return new Response("ok", { headers: { ...none, "x-tag": r.etag || "" } });
};
export const config: Config = { path: "/shared/:place", method: ["GET", "PUT", "DELETE"], rateLimit: { windowSize: 60, windowLimit: 90, aggregateBy: ["ip", "domain"] } };
