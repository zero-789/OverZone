// Every page fades in when you move to it (globals.css .page-in)
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-in h-full">{children}</div>;
}
