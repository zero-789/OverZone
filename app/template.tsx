import { ViewTransition } from "react";

// One page fades into the next (globals.css, .page). A browser that can't do that shows the new page at once
export default function Template({ children }: { children: React.ReactNode }) {
  return <ViewTransition name="page" share="page" default="none"><div className="h-full">{children}</div></ViewTransition>;
}
