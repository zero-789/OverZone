// The new page is there at once and only its last bit of light fades in. No crossfade: two pages over each other
// read as a glitch, and the browser stretches the old one when a scrollbar comes or goes
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-swap h-full">{children}</div>;
}
