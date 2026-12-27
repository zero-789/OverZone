import { cloudGet, cloudKeys, cloudRemove, cloudSave } from "./cloud";
import { locale, t } from "./i18n";

// The own picture and country of a player or a team: one account row each, "face:<player id>" or "face:team:<name>".
// The picture is made small in the browser (about 100 KB) and kept whole, so its place can be changed later.
// cut = only the person, no background. x, y = moved by this % of the frame, z = zoom (team photo: only y, 0 top - 100 bottom)
// land = a country, or for a team also one of the regions in en.json. own = one of your teams or profiles; the team without a name always is yours
export type Face = { img?: string; cut?: true; x?: number; y?: number; z?: number; land?: string; logo?: string; own?: true };
export const teamFace = (name: string) => `team:${name}`;
export const faceOf = (id: string) => (cloudGet(`face:${id}`) as { v?: Face } | undefined)?.v ?? {};
export function saveFace(id: string, v: Face) {
  if (v.img || v.land || v.logo || v.own) cloudSave(`face:${id}`, { v });
  else if (cloudGet(`face:${id}`)) void cloudRemove(`face:${id}`).then((ok) => { if (!ok) cloudSave(`face:${id}`, { v }); });
}

// the teams you play for, also without games yet, and all other teams. played = the team of each game
export function teamsOf(played: string[]) {
  const all = [...new Set(played)].sort(), named = cloudKeys("face:team:").filter((k) => faceOf(k.slice(5)).own).map((k) => k.slice(10)).sort();
  const own = [...(all.includes("") ? [""] : []), ...named];
  return { own, others: all.filter((n) => !own.includes(n)), pick: (name: string) => (own.includes(name) || all.includes(name) ? name : own[0] ?? all[0] ?? "") };
}

// "Just me" knows only the profiles you made yourself, never the players of your team
export function profilesOf<P extends { id: string }>(players: P[], picked: string) {
  const own = players.filter((p) => faceOf(p.id).own);
  return { own, me: (own.find((p) => p.id === picked) ?? own[0])?.id ?? "" };
}

// a picture that fits in w x h, whole. clear = it has see-through parts
export function smaller(c: HTMLCanvasElement, w: number, h: number, clear: boolean) {
  const k = Math.min(1, w / c.width, h / c.height), out = document.createElement("canvas"), g = out.getContext("2d")!;
  out.width = Math.max(1, Math.round(c.width * k)); out.height = Math.max(1, Math.round(c.height * k));
  g.imageSmoothingQuality = "high"; g.drawImage(c, 0, 0, out.width, out.height);
  const webp = out.toDataURL("image/webp", 0.85);
  return { shape: out.width / out.height, url: webp.startsWith("data:image/webp") ? webp : clear ? out.toDataURL("image/png") : out.toDataURL("image/jpeg", 0.82) }; // Safari has no webp
}

// the flags in public/flags.webp, 16 in a row, in this order (drawn by country-flag-icons, MIT)
export const LANDS = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET EU FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XC XK YE YT ZA ZM ZW".split(" ");
let names: Intl.DisplayNames | undefined;
export const regions = () => Object.keys(t.stats.regions);
export const landName = (code: string) => (t.stats.regions as Record<string, string>)[code] ?? (names ??= new Intl.DisplayNames([locale("en")], { type: "region" })).of(code) ?? code;
