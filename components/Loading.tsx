import Icon, { type IconName } from "./Icons";

// Shown while something loads: the closing circle for the maps, the page's own icon anywhere else.
// It waits a moment (.load-in), so a quick load goes straight to the page.
export default function Loading({ text, icon, children }: { text: string; icon?: IconName; children?: React.ReactNode }) {
  return (
    <div role="status" className="load-in grid h-full place-items-center p-6">
      <div className="flex flex-col items-center gap-5">
        {icon ? <span className="load-pulse text-accent"><Icon name={icon} className="size-20" /></span> : <svg viewBox="0 0 100 100" fill="none" aria-hidden="true" className="size-24">
          <circle cx="50" cy="50" r="46" stroke="#7db4ff" strokeWidth="3" className="load-wall" />
          <circle cx="58" cy="46" r="17" stroke="#fff" strokeWidth="2.5" />
          <circle cx="58" cy="46" r="4" fill="#ffb020" />
        </svg>}
        <p className="display text-center text-2xl text-balance">{text}</p>
        {children}
      </div>
    </div>
  );
}
