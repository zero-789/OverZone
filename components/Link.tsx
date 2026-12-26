"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";
import { arm } from "@/lib/sound";

// Next fetches every link it sees ahead of time: more than half of all requests on Home.
// This one waits until you point at it, so the free hosting plan carries many more visitors
export default function Link(p: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  // Motivation starts its music by itself: the browser allows that because of this click
  return <NextLink {...p} onClick={(e) => { if (p.href === "/motivation") arm(); p.onClick?.(e); }} prefetch={near ? null : false}
    onPointerEnter={(e) => { setNear(true); p.onPointerEnter?.(e); }} onFocus={(e) => { setNear(true); p.onFocus?.(e); }} />;
}
