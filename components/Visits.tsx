"use client";

import { Analytics } from "@vercel/analytics/next";

// Counts visits for the Analytics page of the Vercel project. Only the page is sent, never what stands after it:
// a share link can hold a whole strategy, and the address of Stats and Saved can name a scrim or a section
export default function Visits() {
  return <Analytics beforeSend={(e) => ({ ...e, url: e.url.split(/[?#]/)[0] })} />;
}
