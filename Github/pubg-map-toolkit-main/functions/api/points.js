/**
 * Cloudflare Pages Function — /api/points
 *
 * Same HTTP contract as the local `python server.py` endpoint, so the frontend
 * never needs to know where it is running:
 *   GET  /api/points -> { erangel: [...], ..., __types: {...} }
 *   POST /api/points -> accepts the same object, stores it in KV, returns {ok:true}
 *
 * The KV namespace binding name is defined in wrangler.toml (POINTS_KV).
 * Before first deploy, seed the KV "points" key once via `wrangler kv bulk put`
 * (see tools/export_kv_bulk.py), otherwise the hosted site reads an empty store.
 */

const STORE_KEY = "points";

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export async function onRequestGet(context) {
  try {
    const value = await context.env.POINTS_KV.get(STORE_KEY, "json");
    return json(value && typeof value === "object" ? value : {});
  } catch (e) {
    return json({ ok: false, error: e.message }, 500);
  }
}

export async function onRequestPost(context) {
  try {
    const data = await context.request.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("points payload must be a JSON object");
    }
    await context.env.POINTS_KV.put(STORE_KEY, JSON.stringify(data));
    return json({ ok: true });
  } catch (e) {
    return json({ ok: false, error: e.message }, 500);
  }
}