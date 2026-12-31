import { cloudGet, cloudKeys, cloudSave } from "./cloud";
import { uid } from "./plans";

// Your own section on Saved, for example one tournament. One account row each: "section:<id>".
// refs: "plan:<id>" (a strategy). A deleted strategy, or a Map Feed game from before, may leave its ref behind; the pages skip those.
export type Section = { id: string; name: string; refs: string[] };
export const LAST = "zxfps.section"; // the section you were last in: Save strategy starts with it

export const toSection = (key: string, data: unknown): Section => ({ ...(data as { v: Omit<Section, "id"> }).v, id: key.slice(8) });
export const listSections = () => cloudKeys("section:").map((k) => toSection(k, cloudGet(k))).sort(byAge);
export const byAge = (a: Section, b: Section) => a.id.localeCompare(b.id); // ids start with the time they were made
export const saveSection = ({ id, name, refs }: Section) => cloudSave(`section:${id}`, { v: { name, refs } });
export const withRef = (s: Section, ref: string, on: boolean): Section => ({ ...s, refs: [...s.refs.filter((r) => r !== ref), ...(on ? [ref] : [])] });
// a name you already use gives that section, not a second one
export const sectionFor = (name: string, all: Section[]): Section =>
  all.find((s) => s.name.toLowerCase() === name.trim().toLowerCase()) ?? { id: uid(), name: name.trim(), refs: [] };
