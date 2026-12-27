import { lang } from "next/root-params";
import { isLang } from "./langs";
import { words } from "./words";

// The text for a server component, in the language of the page
export async function getT() {
  const l = await lang();
  return words[isLang(l) ? l : "en"];
}
