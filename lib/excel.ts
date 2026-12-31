// A small Excel writer: tables with real charts, that Excel, Google Sheets and LibreOffice can open and change. No package needed
export type Cell = string | number | null | undefined | { date: string } | { share: number | null };
// cols and rows count from 0, row 0 is the heading. A series has its name in the heading of its column, or of `head`
export type Chart = { type: "bar" | "column" | "line" | "radar"; title: string; cats: number; from: number; to: number; series: { col: number; head?: number; color?: string }[]; share?: boolean };
export type Sheet = { name: string; rows: Cell[][]; charts?: Chart[] };

const COLORS = ["E89A10", "3B82D6", "2F9E6E", "C2417A", "7A5BC7", "5B6B82"];
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (n: number): string => (n > 25 ? col(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));
const day = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 864e5) + 25569; // Excel counts days from 1900
const textOf = (c: Cell) => (c === null || c === undefined ? "" : typeof c !== "object" ? String(c) : "date" in c ? c.date : `${Math.round((c.share ?? 0) * 100)}%`);
const numOf = (c: Cell) => (typeof c === "number" ? c : c && typeof c === "object" && "share" in c ? c.share : null);
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (list: [string, string][]) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, to], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${type}" Target="${to}"/>`).join("")}</Relationships>`;

// styles: 0 plain, 1 heading, 2 date, 3 whole or one decimal, 4 percent
function cell(c: Cell, at: string, head: boolean) {
  if (c === null || c === undefined || c === "") return "";
  if (typeof c === "number") return `<c r="${at}" s="${Number.isInteger(c) ? 0 : 3}"><v>${c}</v></c>`;
  if (typeof c === "object") return "date" in c ? `<c r="${at}" s="2"><v>${day(c.date)}</v></c>` : c.share === null ? "" : `<c r="${at}" s="4"><v>${c.share}</v></c>`;
  return `<c r="${at}" t="inlineStr"${head ? ' s="1"' : ""}><is><t xml:space="preserve">${esc(c)}</t></is></c>`;
}
function sheetXml({ rows, charts }: Sheet) {
  const wide = rows[0].map((_, i) => Math.min(40, Math.max(8, ...rows.slice(0, 200).map((r) => textOf(r[i]).length)) + 3));
  return `${XML}<worksheet xmlns="${MAIN}" ${NS}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    + `<sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => cell(c, col(x) + (y + 1), !y)).join("")}</row>`).join("")}</sheetData>${charts?.length ? '<drawing r:id="rId1"/>' : ""}</worksheet>`;
}
function chartXml(s: Sheet, c: Chart) {
  const place = (x: number, a: number, b = a) => esc(`'${s.name.replace(/'/g, "''")}'!$${col(x)}$${a + 1}${b === a ? "" : `:$${col(x)}$${b + 1}`}`), at = s.rows.slice(c.from, c.to + 1);
  const words = (x: number, list: Cell[], a: number, b: number) => `<c:strRef><c:f>${place(x, a, b)}</c:f><c:strCache><c:ptCount val="${list.length}"/>${list.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(textOf(v))}</c:v></c:pt>`).join("")}</c:strCache></c:strRef>`;
  const line = c.type === "line" || c.type === "radar";
  const series = c.series.map((q, i) => {
    const color = `<a:solidFill><a:srgbClr val="${q.color ?? COLORS[i % COLORS.length]}"/></a:solidFill>`, nums = at.map((r) => numOf(r[q.col]));
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${words(q.head ?? q.col, [s.rows[0][q.head ?? q.col]], 0, 0)}</c:tx><c:spPr>${line ? `<a:ln w="28575">${color}</a:ln>` : color}</c:spPr>${line ? '<c:marker><c:symbol val="none"/></c:marker>' : '<c:invertIfNegative val="0"/>'}`
      + `<c:cat>${words(c.cats, at.map((r) => r[c.cats]), c.from, c.to)}</c:cat><c:val><c:numRef><c:f>${place(q.col, c.from, c.to)}</c:f><c:numCache><c:formatCode>${c.share ? "0%" : "General"}</c:formatCode><c:ptCount val="${nums.length}"/>${nums.map((v, k) => (v === null ? "" : `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>`)).join("")}</c:numCache></c:numRef></c:val>${c.type === "line" ? '<c:smooth val="0"/>' : ""}</c:ser>`;
  }).join("");
  const ids = '<c:axId val="1"/><c:axId val="2"/>';
  const plot = c.type === "line" ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:marker val="1"/>${ids}</c:lineChart>`
    : c.type === "radar" ? `<c:radarChart><c:radarStyle val="marker"/><c:varyColors val="0"/>${series}${ids}</c:radarChart>`
    : `<c:barChart><c:barDir val="${c.type === "bar" ? "bar" : "col"}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${series}<c:gapWidth val="60"/>${ids}</c:barChart>`;
  const bar = c.type === "bar", grid = '<c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="D5DAE1"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>';
  return `${XML}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ${NS}><c:roundedCorners val="0"/><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1400" b="1"/></a:pPr><a:r><a:rPr lang="en-US" sz="1400" b="1"/><a:t>${esc(c.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>${plot}`
    + `<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="${bar ? "maxMin" : "minMax"}"/></c:scaling><c:delete val="0"/><c:axPos val="${bar ? "l" : "b"}"/>${c.type === "radar" ? grid : ""}<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="2"/><c:crosses val="autoZero"/></c:catAx>`
    + `<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/>${c.share ? '<c:max val="1"/>' : ""}${c.type === "line" ? "" : '<c:min val="0"/>'}</c:scaling><c:delete val="0"/><c:axPos val="${bar ? "b" : "l"}"/>${grid}<c:numFmt formatCode="${c.share ? "0%" : "General"}" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="1"/><c:crosses val="${bar ? "max" : "autoZero"}"/><c:crossBetween val="between"/></c:valAx></c:plotArea>`
    + `${c.series.length > 1 ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ""}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
}
// the charts stand to the right of the table, one below the other
const drawingXml = (s: Sheet) => `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${s.charts!.map((c, i) => {
  const x = s.rows[0].length + 1, y = 1 + i * 21;
  return `<xdr:twoCellAnchor><xdr:from><xdr:col>${x}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${y}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${x + 11}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${y + 20}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="${esc(c.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" ${NS} r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
}).join("")}</xdr:wsDr>`;

export function excel(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const files: [string, string][] = [], kinds: [string, string][] = [["/xl/workbook.xml", "sheet.main"], ["/xl/styles.xml", "styles"]];
  let n = 0;
  sheets.forEach((s, i) => {
    files.push([`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]);
    kinds.push([`/xl/worksheets/sheet${i + 1}.xml`, "worksheet"]);
    if (!s.charts?.length) return;
    files.push([`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, rels([["drawing", `../drawings/drawing${i + 1}.xml`]])], [`xl/drawings/drawing${i + 1}.xml`, drawingXml(s)]);
    files.push([`xl/drawings/_rels/drawing${i + 1}.xml.rels`, rels(s.charts.map((c) => { files.push([`xl/charts/chart${++n}.xml`, chartXml(s, c)]); return ["chart", `../charts/chart${n}.xml`]; }))]);
    kinds.push([`/xl/drawings/drawing${i + 1}.xml`, "drawing"]);
  });
  const type = (k: string) => (k === "drawing" ? "application/vnd.openxmlformats-officedocument.drawing+xml" : k === "chart" ? "application/vnd.openxmlformats-officedocument.drawingml.chart+xml" : `application/vnd.openxmlformats-officedocument.spreadsheetml.${k}+xml`);
  for (let i = 1; i <= n; i++) kinds.push([`/xl/charts/chart${i}.xml`, "chart"]);
  return zip([
    ["[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${kinds.map(([p, k]) => `<Override PartName="${p}" ContentType="${type(k)}"/>`).join("")}</Types>`],
    ["_rels/.rels", rels([["officeDocument", "xl/workbook.xml"]])],
    ["xl/workbook.xml", `${XML}<workbook xmlns="${MAIN}" ${NS}><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", rels([...sheets.map((_, i): [string, string] => ["worksheet", `worksheets/sheet${i + 1}.xml`]), ["styles", "styles.xml"]])],
    ["xl/styles.xml", `${XML}<styleSheet xmlns="${MAIN}"><numFmts count="2"><numFmt numFmtId="164" formatCode="d mmm yyyy"/><numFmt numFmtId="165" formatCode="#,##0.0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFE2AE"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="165" applyNumberFormat="1"/><xf numFmtId="9" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...files,
  ]);
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
// shortcut: files are stored, not made smaller. A season of games stays under a few MB; use CompressionStream if that changes
export function zip(files: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], list: Uint8Array[] = [];
  let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), body = enc.encode(text), sum = crc(body);
    const head = (central: boolean) => {
      const d = new DataView(new ArrayBuffer(central ? 46 : 30)), o = central ? 2 : 0;
      d.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
      if (central) d.setUint16(4, 20, true);
      d.setUint16(4 + o, 20, true); d.setUint16(6 + o, 0x800, true); // names in UTF-8
      d.setUint16(12 + o, 0x5c21, true); // a fixed day: 1 Jan 2026
      d.setUint32(14 + o, sum, true); d.setUint32(18 + o, body.length, true); d.setUint32(22 + o, body.length, true); d.setUint16(26 + o, n.length, true);
      if (central) d.setUint32(42, at, true);
      return new Uint8Array(d.buffer);
    };
    list.push(head(true), n);
    parts.push(head(false), n, body);
    at += 30 + n.length + body.length;
  }
  const size = list.reduce((a, b) => a + b.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  const all = [...parts, ...list, new Uint8Array(end.buffer)], out = new Uint8Array(at + size + 22);
  let to = 0;
  for (const p of all) { out.set(p, to); to += p.length; }
  return out;
}
