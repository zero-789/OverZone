import { cloudGet, cloudSave } from "./cloud";

// Your own username and picture: the account row "me". img = 256 x 256, cut to the circle in the browser (about 15 KB)
export type Me = { name?: string; img?: string };
export const NAME_MAX = 24;
export const meOf = () => (cloudGet("me") as { v?: Me } | undefined)?.v ?? {};
export const saveMe = (v: Me) => cloudSave("me", { v });
