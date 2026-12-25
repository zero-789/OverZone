"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

// Next fetches every link it sees ahead of time: more than half of all requests on Home.
// This one waits until you point at it, so the free hosting plan carries many more visitors
export default function Link(p: ComponentProps<typeof NextLink>) {
  const [near, setNear] = useState(false);
  return <NextLink {...p} prefetch={near ? null : false}
    onPointerEnter={(e) => { setNear(true); p.onPointerEnter?.(e); }} onFocus={(e) => { setNear(true); p.onFocus?.(e); }} />;
}
