// node scripts/check-board.mjs : checks moving, stacking, grouping, copying and the replay order (no browser)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const load = (file, deps = {}) => {
  const js = ts.transpileModule(readFileSync(new URL(`../lib/${file}.ts`, import.meta.url), "utf8"), { compilerOptions: { module: "commonjs", target: "es2022" } }).outputText;
  const m = { exports: {} };
  new Function("module", "exports", "require", js)(m, m.exports, (n) => deps[n] ?? {});
  return m.exports;
};
const b = load("board");
const units = {
  speedOf: () => 5,
  pathMetres: (p, m) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - p[i].x, q.y - p[i].y) * m, 0),
};
const r = load("replay", { "./board": b, "./units": units });

const M = "erangel";
const line = (id, x, more = {}) => ({ id, map: M, type: "line", points: [x, 100, x + 50, 100], ...more });
const s = {
  items: [line("aaaaaaaa1", 100, { ends: ["u1", "u2"] }), line("aaaaaaab1", 300), { ...line("other", 1), map: "rondo" }],
  pins: [{ id: "aaaaaaac1", map: M, type: "enemy", x: 0.95, y: 0.5 }],
  circles: [{ map: M, x: 0.5, y: 0.5, d: 4000, z: 1 }, { map: M, x: 0.5, y: 0.5, d: 2000, z: 2 }],
  units: [{ id: "u1", map: M, kind: "player", path: [{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.1 }] }, { id: "u2", map: M, kind: "team", path: [{ x: 0.3, y: 0.3 }] }],
};
const ids = (x) => b.objectsOf(x, M).map((o) => o.id);
const all = b.toSel(b.objectsOf(s, M));

assert.deepEqual(ids(s), ["erangel:1", "erangel:2", "aaaaaaac1", "aaaaaaaa1", "aaaaaaab1", "u1", "u2"]);
const top = b.reorder(s, M, { ...b.noSel, circles: ["erangel:1"] }, "front");
assert.equal(ids(top).at(-1), "erangel:1");
assert.equal(ids(b.reorder(top, M, { ...b.noSel, units: ["u2"] }, "back"))[0], "u2");
assert.deepEqual(ids(b.reorder(s, M, { ...b.noSel, pins: ["aaaaaaac1"] }, "up")).slice(2, 4), ["aaaaaaaa1", "aaaaaaac1"]);
assert.equal(ids({ ...top, items: [...top.items, line("new", 5)] }).at(-1), "new", "a new object lands on top");
assert.equal(b.reorder(top, M, { ...b.noSel, circles: ["erangel:1"] }, "front"), top, "no change, no undo step");

// moves as one block: the marker is 50 from the edge, so everything moves 50, not 200
const m = b.moveSel(s, M, 8000, all, 200, 0);
assert.ok(Math.abs(m.pins[0].x - 1) < 1e-9 && Math.abs(m.items[1].points[0] - 350) < 1e-9 && Math.abs(m.units[0].path[1].x - 0.25) < 1e-9);
assert.deepEqual(m.items[0].ends, ["u1", "u2"], "still tied to players that moved along");
assert.equal(m.items[2], s.items[2], "another map is not touched");
assert.deepEqual(b.moveSel(s, M, 8000, { ...b.noSel, items: ["aaaaaaaa1"], units: ["u1"] }, 10, 0).items[0].ends, ["u1", null]);
// circle 2 stays inside circle 1 (room: 1000 m = 125 units); circle 1 takes circle 2 along
assert.ok(Math.abs(b.moveSel(s, M, 8000, { ...b.noSel, circles: ["erangel:2"] }, 400, 0).circles[1].x - 0.625) < 1e-9);
assert.ok(Math.abs(b.moveSel(s, M, 8000, { ...b.noSel, circles: ["erangel:1"] }, 100, 0).circles[1].x - 0.6) < 1e-9);

const g = b.setGroup(s, M, { ...b.noSel, pins: ["aaaaaaac1"], units: ["u1"] }, "g1");
const objs = b.objectsOf(g, M);
assert.deepEqual(b.toSel(b.withGroups(objs, [objs.find((o) => o.id === "u1")])), { items: [], pins: ["aaaaaaac1"], circles: [], units: ["u1"] });
let n = 0;
const c = b.copySel(g, M, all, 10, () => `n${n++}`);
assert.equal(c.state.items.length, 5);
assert.equal(c.state.pins[1].g, c.state.units[2].g);
assert.notEqual(c.state.pins[1].g, "g1", "a copy is its own group");
assert.ok(c.state.items[3].ends.every((id) => c.sel.units.includes(id)), "copied lines follow the copied players");
assert.equal(b.objectsOf(b.removeSel(s, M, all), M).length, 0);

const show = r.replayAll;
const tl = r.timeline({ ...s, items: [...s.items, { ...line("aaaaaaaz1", 0), type: "flight" }] }, M, 8000, show);
const order = tl.steps.map((x) => x.id).filter((id) => id.startsWith("aaaaaaa"));
assert.deepEqual(order, ["aaaaaaaa1", "aaaaaaab1", "aaaaaaac1", "aaaaaaaz1"], "in the order they were made, the plane too");
// what you did: line, player 1 + route, player 2 + route, a pen stroke, then player 1 is not waited for
const at = (i) => (1e12 + i * 1000).toString(36).padStart(8, "0") + "ab";
const when = (i) => 1e12 + i * 1000;
const man = (i, m, x) => ({ id: at(i), map: M, kind: "player", mode: "foot", path: [{ x: 0, y: 0 }, { x, y: 0 }], m: when(m) });
const story = { items: [line(at(1), 0), line(at(9), 0)], pins: [], circles: [{ map: M, x: 0, y: 0, d: 9, z: 1, m: when(6) }], units: [man(2, 3, 0.1), man(4, 5, 0.2)] };
const st = r.timeline(story, M, 8000, show);
assert.deepEqual(st.steps.map((x) => x.id), [at(1), at(2), at(4), at(9)]);
assert.equal(st.moves.length, 1, "routes and circles made one after another play together");
assert.ok(st.moves[0].from < 2 && st.steps[3].from === st.moves[0].to, "players move before the last stroke, not at the end");
assert.equal(r.routeTime(st, at(2), st.moves[0].from), 0);
assert.equal(r.routeTime(st, at(4), st.moves[0].to), st.moves[0].routeEnd);
assert.ok(!r.routeUp(st, at(2), 0) && r.routeUp(st, at(2), st.moves[0].from));
const fast = r.timeline(story, M, 8000, { ...show, move: 2 });
assert.ok(Math.abs((fast.moves[0].to - fast.moves[0].from) * 2 - (st.moves[0].to - st.moves[0].from)) < 1e-9 && fast.steps[0].to === st.steps[0].to, "moving has its own speed");
const mid = (st.moves[0].from + st.moves[0].to) / 2;
assert.ok(Math.abs(r.sameMoment(st, fast, mid) - (fast.moves[0].from + fast.moves[0].to) / 2) < 1e-9, "a new speed goes on from the same moment");
const less = r.timeline(b.setHidden(story, M, { ...b.noSel, units: [at(2)] }, true), M, 8000, show);
assert.deepEqual([less.steps.length, less.moves[0].units], [3, [at(4)]], "one player hidden, the other still plays");
assert.equal(r.timeline({ items: [], pins: [], circles: [], units: [] }, M, 8000, r.replayAll).end, 0);
console.log("board and replay: ok");

// keys: defaults, a change, a key taken over, back to the default
const sent = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };
const k = load("keymap", { "./i18n": { t: { keys: { words: {} } } }, "./useKeys": { keyOf: (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key) } });
assert.equal(k.findKey({}, "maps", k.comboOf({ ...sent, key: "p" })), "pen");
assert.equal(k.findKey({}, "maps", k.comboOf({ ...sent, key: "P", shiftKey: true })), "pen");
assert.equal(k.findKey({}, "maps", k.comboOf({ ...sent, key: "}", ctrlKey: true, shiftKey: true })), "front");
assert.equal(k.findKey({}, "maps", k.comboOf({ ...sent, key: "+", shiftKey: true })), "zoomIn");
assert.equal(k.findKey({}, "maps", " "), "replay");
assert.equal(k.findKey({}, "feed", " "), "play");
assert.equal(k.findMouse({}, "feed", 2), "away");
const taken = k.rebind({}, "erase", "key", "p");
assert.deepEqual(taken.lost, [{ id: "pen", now: "e" }], "the pen gets the eraser's old key");
assert.deepEqual([k.findKey(taken.next, "maps", "p"), k.findKey(taken.next, "maps", "e")], ["erase", "pen"]);
assert.deepEqual(k.rebind(taken.next, "erase", "key", "e").next, {}, "swapping back leaves no changes");
assert.deepEqual(k.rebind({}, "clear", "key", "p").lost, [{ id: "pen", now: "" }], "no old key to give");
const both = k.rebind({}, "pen", "key", "v"); // V is spawns on Maps and sound on Map Feed
assert.deepEqual(both.lost, [{ id: "spawns", now: "p" }, { id: "mute", now: "p" }]);
assert.deepEqual(k.rebind({}, "grid", "key", "q").next, { grid: "q", lock: "g" });
assert.deepEqual(k.rebind({}, "replay", "key", "p").lost, [{ id: "pen", now: "" }], "Space already plays the video on Map Feed");
assert.equal(k.rebind({}, "mute", "key", "g").lost.length, 0, "Maps and Map Feed can use one key for two things");
for (const page of ["maps", "feed", "vod"]) for (const slot of ["key", "mouse"]) {
  const used = k.actions.filter((a) => !a.only || a.only.includes(page)).map((a) => a[slot]).filter(Boolean);
  assert.equal(new Set(used).size, used.length, `two default actions share a ${slot} on ${page}`);
}
assert.equal(k.keyText("ctrl+shift+g"), "Ctrl+Shift+G");
assert.equal(k.keyText("+"), "+");
// Map Feed: markers use the height of the video, players its width
const v = { items: [], circles: [], pins: [{ id: "p", map: M, x: 0.5, y: 0.5 }], units: [{ id: "u", map: M, kind: "player", path: [{ x: 0.5, y: 0.25 }] }] };
const w = b.moveSel(v, M, 8000, { ...b.noSel, pins: ["p"], units: ["u"] }, 0, 90, { w: 1600, h: 900 });
assert.ok(Math.abs(w.pins[0].y - 0.6) < 1e-9 && Math.abs(w.units[0].path[0].y - 0.30625) < 1e-9);
console.log("keys: ok");

// strategies in a link: comes back the same, thinner, with new ids, and junk is thrown out
const p = load("plans", { "./board": b, "./cloud": {}, "./markers": load("markers") });
const wave = Array.from({ length: 200 }, (_, i) => [i * 2, 300 + Math.sin(i / 20) * 80]).flat();
assert.ok(p.thin(wave).length < 80, "a stroke loses the points nobody sees");
assert.deepEqual(p.thin([0, 0, 5, 0, 10, 0]), [0, 0, 10, 0]);
const base = { map: M, color: "#ffb020", width: 4, size: 24, step_m: 100, angle: 60, fill: false, fillAlpha: 0.25, fillColor: "", rot: 0 };
const plan = { name: "Hold ✓", map: M, data: {
  items: [{ ...base, id: "a", type: "pen", points: wave }, { ...base, id: "b", type: "line", points: [1, 2, 3, 4], ends: ["u1", null] }],
  pins: [{ id: "m", map: M, type: "danger", x: 0.25, y: 0.5 }], circles: [{ map: M, x: 0.5, y: 0.5, d: 3000, z: 2 }],
  units: [{ id: "u1", map: M, kind: "team", name: "Rivals", color: "#ff0000", mode: "vehicle", photo: "data:x", path: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }], cp: [0, 7] }] } };
const code = await p.packPlan(plan);
const got = await p.unpackPlan(code, [M]);
assert.equal(got.name, plan.name);
assert.equal(got.data.items[1].ends[0], got.data.units[0].id, "the line still holds the player");
assert.deepEqual([got.data.units[0].mode, got.data.units[0].cp[1], got.data.units[0].photo, got.data.circles[0].z], ["vehicle", 7, undefined, 2]);
assert.ok(code.length < 900, `short enough (${code.length})`);
assert.equal(await p.unpackPlan(code, ["rondo"]), null);
assert.equal(await p.unpackPlan(code.slice(0, 40), [M]), null);
assert.equal(await p.unpackPlan("%%%", [M]), null);
// your own map travels after a dot, under the same id every time; anything that is not a picture is refused
const mine = await p.packPlan({ ...plan }, { name: "Mine", km: 6 });
const [one, two] = [await p.unpackPlan(`${mine}._9j_AA`, [M]), await p.unpackPlan(`${mine}._9j_AA`, [M])];
assert.deepEqual([one.own.name, one.own.km, one.map === one.own.id, one.map === two.map, one.data.items.every((i) => i.map === one.map)], ["Mine", 6, true, true, true]);
assert.equal(await p.unpackPlan(`${mine}.AAAA`, [M]), null);
const linked = await p.unpackPlan(await p.packPlan({ name: "x", map: M, data: story }), [M]);
const lt = r.timeline(linked.data, M, 8000, show);
assert.deepEqual([lt.steps.length, lt.moves.length, lt.steps[3].from === lt.moves[0].to, lt.steps[3].id === linked.data.items[1].id], [4, 1, true, true], "a shared link keeps the order");
const odd = p.cleanPlan({ name: 5, map: M, data: { items: [null, { type: "script" }, { type: "line", points: ["x", 1e99, null, 2], color: "url(x)" }], units: "no", pins: [{ type: "nope" }] } }, [M]);
assert.deepEqual([odd.data.items.length, odd.data.items[0].points, odd.data.items[0].color, odd.data.pins.length], [1, [0, 3000, 0, 2], "#ffb020", 0]);
console.log("strategies: ok");

// Simulated circles: each inside the one before, inside the map, and the last one all on land
const { zones } = load("zones");
const land = JSON.parse(readFileSync(new URL("../data/land.json", import.meta.url), "utf8"));
// the backup: what zip() writes, unzip() reads; also when a computer packed it again
const { deflateRawSync } = await import("node:zlib");
const { zip } = load("excel"), { unzip } = load("unzip", { "./plans": p });
const packed = zip([["Teams and players.json", '{"people":[]}'], ["Stats/x.csv", "a"], ["Maps/é.json", "{}"]]);
assert.deepEqual(await unzip(new Blob([packed]), (n) => n.endsWith(".json")), [["Teams and players.json", '{"people":[]}'], ["Maps/é.json", "{}"]]);
const tight = (() => { // one file, deflated
  const name = Buffer.from("a.json"), body = deflateRawSync(Buffer.from('{"a":1}')), h = Buffer.alloc(30), c = Buffer.alloc(46), e = Buffer.alloc(22);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt16LE(name.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(body.length, 20); c.writeUInt16LE(name.length, 28);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 10); e.writeUInt32LE(30 + name.length + body.length, 16);
  return Buffer.concat([h, name, body, c, name, e]);
})();
assert.deepEqual(await unzip(new Blob([tight]), () => true), [["a.json", '{"a":1}']]);
await assert.rejects(unzip(new Blob(["not a zip, only some text"]), () => true));
assert.equal(p.cleanPhoto("https://example.com/x.png"), undefined, "a logo is a picture, never an address");
console.log("backup zip: ok");

const sim = load("simulate", { "@/data/land.json": { default: land, __esModule: true } });
assert.ok(sim.landShare("erangel", 0.05, 0.95, 0.02) === 0 && sim.landShare("erangel", 0.45, 0.5, 0.01) === 1, "sea and Pochinki");
for (const map of ["erangel", "miramar", "rondo"]) {
  for (let i = 0; i < 500; i++) {
    const c = sim.simulateCircles(map, zones[map], 8000);
    assert.equal(c.length, 8);
    c.forEach((q, n) => {
      const r = q.d / 16000;
      assert.ok(q.x - r > -1e-9 && q.y - r > -1e-9 && q.x + r < 1 + 1e-9 && q.y + r < 1 + 1e-9 || n > 0);
      if (n) assert.ok(Math.hypot(q.x - c[n - 1].x, q.y - c[n - 1].y) + r <= c[n - 1].d / 16000 + 1e-9, "inside the one before");
    });
    assert.equal(sim.landShare(map, c[7].x, c[7].y, c[7].d / 16000), 1, `${map} ends on land`);
  }
}

// line ends join each other and markers
{
  const [p, q] = [line("aaaaaaaa1", 100), line("aaaaaaab1", 150)]; // 100-150 and 150-200: one shared end
  assert.deepEqual(b.nearest(b.tipsOf(p), { x: 144, y: 104 }, 14), { x: 150, y: 100 });
  assert.equal(b.nearest(b.tipsOf(p), { x: 125, y: 100 }, 14), null, "the middle of a line does not stick");
  assert.deepEqual(b.endsAt([p, q], { x: 150, y: 100 }), [{ id: "aaaaaaaa1", n: 1 }, { id: "aaaaaaab1", n: 0 }]);
  assert.equal(b.endsAt([{ ...p, ends: [null, "u1"] }], { x: 150, y: 100 }).length, 0, "an end that holds a player stays with the player");
  const on = { ...s, items: [p, q], pins: [{ id: "aaaaaaac1", map: M, type: "enemy", x: 0.15, y: 0.1 }] };
  const moved = b.moveSel(on, M, 8000, { ...b.noSel, pins: ["aaaaaaac1"] }, 10, 20).items;
  assert.deepEqual([moved[0].points, moved[1].points], [[100, 100, 160, 120], [160, 120, 200, 100]], "lines follow their marker");
}

// VOD review: shared time, following, places of files, and where the pictures stand
{
  const v = load("vod");
  assert.deepEqual(v.spanOf([{ off: 0, dur: 60 }, { off: 5, dur: 50 }, { off: -3, dur: 0 }]), { lo: -5, hi: 60 }, "a video that is not loaded does not count");
  assert.equal(v.follow(2, 1).jump, true);
  assert.equal(v.follow(0.01, 0.5).rate, 0.5);
  assert.ok(v.follow(0.5, 1).rate > 1 && v.follow(-0.5, 1).rate < 1, "late plays faster, early plays slower");
  assert.deepEqual([v.follow(0.15, 1, { now: 1 }).rate, v.follow(0.15, 1, { now: 1.25 }).rate], [1, 1.25], "YouTube goes on until the gap is closed");
  const p = v.fresh().players, a = { name: "a.mp4", size: 1 }, c = { name: "c.mp4", size: 3 };
  const was = p.map((x, i) => (i === 2 ? { ...x, file: "a.mp4", size: 1 } : x));
  assert.deepEqual(v.seats(was, [false, false, false, false], [c, a]), [0, 2], "a known file goes back to its own place");
  assert.deepEqual(v.seats(p, [true, true, true, false], [a, c]), [3, null], "only four fit");
  assert.deepEqual(v.seats(p, [true, true, false, false], [a], 0), [0], "swapped in its place");
  for (const box of [{ x: 0, y: 0, w: 1880, h: 540 }, { x: 0, y: 0, w: 800, h: 900 }, { x: 0, y: 60, w: 400, h: 500 }]) for (const n of [0, 1, 3]) for (const bar of [undefined, 44]) {
    const { area, strip } = v.layout(box, n, { gap: 8, bar, clear: 300 });
    assert.equal(strip.length, bar && box.w > box.h ? 0 : n);
    assert.ok(Math.abs(area.w / area.h - 16 / 9) < 0.01);
    for (const r of [area, ...strip]) assert.ok(r.x >= box.x - 0.01 && r.y >= box.y - 0.01 && r.x + r.w <= box.x + box.w + 0.01 && r.y + r.h <= box.y + box.h + 0.01, "inside the window");
    for (const r of strip) assert.ok(r.x >= area.x + area.w || r.y >= area.y + area.h, "never on the big picture");
  }
  const tape = load("tape", { "./gdrive": { DRIVE_KEY: "" }, "./tournaments": { youtubeId: (u) => /(?:youtu\.be\/|[?&]v=)([\w-]{11})/.exec(u)?.[1] ?? null } });
  const read = tape.readLink;
  // YouTube plays for a moment to get its first picture: no sound before it is asked to play
  const sent = [], yt = { postMessage: (m) => sent.push(JSON.parse(m).func) }, hears = [], real = globalThis.window;
  globalThis.window = { addEventListener: (_, fn) => hears.push(fn), removeEventListener() {}, setInterval: () => 0, clearInterval() {} };
  const deck = new tape.YtDeck({ contentWindow: yt }, () => {}, () => {});
  deck.muted = false;
  hears[0]({ origin: "https://www.youtube-nocookie.com", source: yt, data: JSON.stringify({ event: "infoDelivery", info: { playerState: 1, duration: 60 } }) });
  assert.ok(sent.includes("pauseVideo") && !sent.includes("unMute"), "quiet until it plays");
  deck.play();
  assert.deepEqual(sent.slice(-2), ["unMute", "playVideo"], "then with sound");
  globalThis.window = real;
  for (const [text, link] of [["https://youtu.be/M7lc1UVf-VE?t=3", "yt:M7lc1UVf-VE"], ["www.youtube.com/watch?v=M7lc1UVf-VE", "yt:M7lc1UVf-VE"], ["https://a.example/x/clip.MP4?ex=1", "url:https://a.example/x/clip.MP4?ex=1"]]) assert.equal(read(text).link, link, text);
  for (const [text, no] of [["https://drive.google.com/file/d/1l_5RK28JRL19wpT22B-DY9We3TVXnnQQ/view", "noDrive"], ["https://drive.google.com/drive/folders/1l_5RK28JRL19wpT22B-DY9We3TVXnnQQ", "badLink"], ["https://www.twitch.tv/videos/335921245", "noTwitch"], ["https://kick.com/a/videos/b", "noKick"], ["https://www.tiktok.com/@a.b/video/6718335390845095173", "badLink"], ["https://evil.example/?v=M7lc1UVf-VE", "badLink"], ["http://a.example/x.mp4", "badLink"], ["javascript:alert(1)//.mp4", "badLink"], ["hello", "badLink"]]) assert.equal(read(text).no, no, text);
}
