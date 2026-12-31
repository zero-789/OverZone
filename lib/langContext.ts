"use client";

import { createContext } from "react";
import type { Lang } from "./langs";

// Only read while the server draws a page (lib/i18n.ts)
const LangContext = createContext<Lang>("en");
export const LangProvider = LangContext.Provider;
export default LangContext;
