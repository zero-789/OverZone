// VOD review: plays a video from the visitor's own Google Drive. A <video> can't send their permission along, so it asks for
// /vod-drive/<file id> and this helper fetches that part from Google. Every other request goes its normal way.
// The permission stays in the page (lib/gdrive.ts) and is asked for each time.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => { if (e.data === "claim") e.waitUntil(self.clients.claim()); });

const ask = (client, id) => new Promise((ok) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = (e) => ok(e.data);
  setTimeout(() => ok(null), 10000);
  client.postMessage({ drive: id }, [port2]);
});

async function part(e, id) {
  const client = await self.clients.get(e.clientId), leave = client && (await ask(client, id));
  if (!leave || !leave.size) return new Response(null, { status: 403 });
  const { token, size } = leave, want = /^bytes=(\d+)-(\d*)$/.exec(e.request.headers.get("range") || "");
  const from = want ? Number(want[1]) : 0, to = want && want[2] ? Math.min(Number(want[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}`, Range: `bytes=${from}-${to}` }, signal: e.request.signal });
  if (r.status === 401) client.postMessage({ gone: true });
  if (!r.ok) return new Response(null, { status: r.status });
  const headers = { "Content-Type": r.headers.get("content-type") || "video/mp4", "Content-Length": String(to - from + 1), "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (want) headers["Content-Range"] = `bytes ${from}-${to}/${size}`;
  return new Response(r.body, { status: want ? 206 : 200, headers });
}

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url), id = u.origin === self.location.origin && /^\/vod-drive\/([\w-]{10,})$/.exec(u.pathname);
  if (id) e.respondWith(part(e, id[1]).catch(() => new Response(null, { status: 502 })));
});
