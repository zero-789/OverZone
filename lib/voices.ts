import { Alegreya, Anton, Archivo_Black, Courier_Prime, League_Gothic } from "next/font/google";
import type { TopicId } from "./journey";

// How the words of each section look. They load with this page only
const anton = Anton({ subsets: ["latin"], weight: "400", preload: false });
const wide = Archivo_Black({ subsets: ["latin"], weight: "400", preload: false });
const narrow = League_Gothic({ subsets: ["latin"], weight: "400", preload: false });
const book = Alegreya({ subsets: ["latin"], weight: ["500"], style: ["normal", "italic"], preload: false });
const typed = Courier_Prime({ subsets: ["latin"], weight: "700", preload: false });

// gap = air between two lines, in em. even = all lines the same size, for the quiet ones. max = the greatest size
export type Voice = { font: string; weight: number; italic?: true; gap: number; even?: true; max: string };
const site: Voice = { font: "var(--font-condensed), sans-serif", weight: 700, gap: 0.17, max: "12rem" };
const loud: Voice = { font: anton.style.fontFamily, weight: 400, gap: 0.2, max: "11rem" };
const big: Voice = { font: wide.style.fontFamily, weight: 400, gap: 0.22, max: "9rem" };
const quiet: Voice = { font: book.style.fontFamily, weight: 500, gap: 0.14, even: true, max: "6.5rem" };
export const voices: Record<TopicId, Voice> = {
  confidence: big, team: { ...big, max: "8rem" }, discipline: { ...site, even: true }, dedication: site, trash: { ...loud, gap: 0.3 }, back: loud,
  pressure: { font: narrow.style.fontFamily, weight: 400, gap: 0.14, max: "14rem" }, mind: { ...quiet, italic: true }, loss: quiet, humble: { ...quiet, italic: true, max: "5rem" },
  own: { font: typed.style.fontFamily, weight: 700, gap: 0.3, even: true, max: "5rem" },
};

// How they come in (data-m in globals.css): every section has a few ways that fit its mood, and one quote after the other takes the next one
export type Move = "up" | "stand" | "step" | "slam" | "calm" | "press" | "meet" | "climb" | "fall" | "bow" | "flip" | "swing" | "pop" | "slide" | "stack" | "type" | "rain" | "wave" | "scatter" | "flicker" | "drift" | "squeeze";
export const moves: Record<TopicId, Move[]> = {
  confidence: ["stand", "wave", "flip", "slide", "pop"], discipline: ["step", "type", "stack", "flip"], dedication: ["up", "wave", "stack", "type"], trash: ["slam", "scatter", "swing", "flicker", "pop"],
  mind: ["calm", "drift", "wave", "bow"], pressure: ["press", "flicker", "squeeze", "type", "slam"], team: ["meet", "slide", "scatter", "pop", "squeeze"], back: ["climb", "stack", "stand", "swing", "wave"],
  loss: ["fall", "rain", "drift", "type"], own: ["type", "step", "calm", "flicker"], humble: ["bow", "drift", "up", "fall"],
};
export const byLetter = new Set<Move>(["type", "rain", "wave", "scatter", "flicker", "drift", "squeeze"]); // these move every letter, the others whole words
