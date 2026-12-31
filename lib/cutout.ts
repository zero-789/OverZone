// Takes a person out of a photo with MODNet (Apache 2.0) on onnxruntime-web (MIT), files in public/cutout.
// It runs in the browser: the photo is never uploaded. The files (28 MB) are only fetched when a photo is added.
type Tensor = { data: Float32Array; dims: number[]; dispose(): void };
type Ort = { env: { wasm: { wasmPaths: string; numThreads: number } }; Tensor: new (type: "float32", data: Float32Array, dims: number[]) => Tensor; InferenceSession: { create(url: string): Promise<{ inputNames: string[]; outputNames: string[]; run(feeds: Record<string, Tensor>): Promise<Record<string, Tensor>> }> } };
let ready: Promise<{ ort: Ort; model: Awaited<ReturnType<Ort["InferenceSession"]["create"]>> }> | null = null;
const load = () => (ready ??= (async () => {
  const at = `${location.origin}/cutout/`, ort = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${at}ort.wasm.min.mjs`)) as Ort;
  ort.env.wasm.wasmPaths = at; ort.env.wasm.numThreads = 1;
  return { ort, model: await ort.InferenceSession.create(`${at}modnet.onnx`) };
})().catch((e) => { ready = null; throw e; }));

const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d", { willReadFrequently: true })!] as const; };
// the box around everything you can see, or null when that is (almost) nothing
function seen(g: CanvasRenderingContext2D, w: number, h: number) {
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return n < w * h * 0.02 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, full: n / (w * h) };
}

// a photo as a canvas, at most `most` px wide or high
export async function open(file: Blob, most: number) {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, most / Math.max(img.width, img.height)), [c, g] = canvas(Math.round(img.width * k), Math.round(img.height * k));
  g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c;
}
// the person alone, cut to the edges of the person, nothing of them left out. null = no person found
export async function cutOut(photo: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  const w = photo.width, h = photo.height, [c, g] = canvas(w, h);
  g.drawImage(photo, 0, 0);
  const before = seen(g, w, h);
  if (!before || before.full > 0.97) { // not cut out already
    const s = 512 / Math.min(w, h), mw = Math.min(1024, Math.round((w * s) / 32) * 32), mh = Math.min(1024, Math.round((h * s) / 32) * 32), [, sg] = canvas(mw, mh);
    sg.imageSmoothingQuality = "high"; sg.drawImage(c, 0, 0, mw, mh);
    const px = sg.getImageData(0, 0, mw, mh), n = mw * mh, input = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) input[i + n * j] = px.data[i * 4 + j] / 127.5 - 1;
    const { ort, model } = await load(), tensor = new ort.Tensor("float32", input, [1, 3, mh, mw]);
    const out = (await model.run({ [model.inputNames[0]]: tensor }))[model.outputNames[0]];
    for (let i = 0; i < n; i++) px.data[i * 4 + 3] = Math.max(0, Math.min(1, (out.data[i] - 0.05) / 0.9)) * 255;
    tensor.dispose(); out.dispose();
    const [mask, mg] = canvas(mw, mh);
    mg.putImageData(px, 0, 0);
    g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0, w, h);
  }
  const box = seen(g, w, h);
  if (!box) return null;
  const [end, eg] = canvas(box.w, box.h);
  eg.drawImage(c, -box.x, -box.y);
  return end;
}
