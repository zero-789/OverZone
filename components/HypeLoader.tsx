"use client";

import dynamic from "next/dynamic";
import { t } from "@/lib/i18n";
import Loading from "./Loading";

// the players and the wall load only when this page is open
const Hype = dynamic(() => import("./Hype"), { ssr: false, loading: () => <Loading text={t.hype.loading} icon="trophy" /> });
export default function HypeLoader() { return <Hype />; }
