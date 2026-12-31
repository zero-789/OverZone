import { pipe } from "./plans";

// Reads the text files out of a ZIP: ours (stored) and one that a computer packed again (deflate). No package needed
export async function unzip(file: Blob, want: (name: string) => boolean, most = 60_000_000): Promise<[string, string][]> {
  if (file.size > most) throw new Error("too big");
  const b = new Uint8Array(await file.arrayBuffer()), d = new DataView(b.buffer), text = new TextDecoder(), out: [string, string][] = [];
  let end = b.length - 22, room = most;
  while (end >= 0 && d.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("no zip");
  let at = d.getUint32(end + 16, true);
  for (let n = d.getUint16(end + 10, true); n > 0 && d.getUint32(at, true) === 0x02014b50; n--) {
    const how = d.getUint16(at + 10, true), size = d.getUint32(at + 20, true), long = d.getUint16(at + 28, true), from = d.getUint32(at + 42, true);
    const name = text.decode(b.subarray(at + 46, at + 46 + long));
    at += 46 + long + d.getUint16(at + 30, true) + d.getUint16(at + 32, true);
    if (!want(name) || (how !== 0 && how !== 8)) continue;
    const start = from + 30 + d.getUint16(from + 26, true) + d.getUint16(from + 28, true), body = b.slice(start, start + size);
    const plain = how ? await pipe(body, new DecompressionStream("deflate-raw"), room) : body;
    if ((room -= plain.length) < 0) throw new Error("too big");
    out.push([name, text.decode(plain)]);
  }
  return out;
}
