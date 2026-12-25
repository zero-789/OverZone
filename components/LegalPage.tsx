import { t } from "@/lib/i18n";

const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

// Privacy policy and terms: the text is in messages/en.json, the public address in NEXT_PUBLIC_CONTACT_EMAIL
export default function LegalPage({ of }: { of: "privacy" | "terms" }) {
  const page = t.legal[of];
  return (
    <article className="max-w-3xl px-4 pb-24 pt-6 md:px-10">
      <h1 className="display text-5xl leading-none max-sm:text-4xl short:text-4xl">{page.title}</h1>
      <p className="mt-4 text-lg text-pretty">{page.intro}</p>
      <p className="mt-2 text-sm text-muted">{t.legal.updated}</p>
      {(page.parts as [string, string[]][]).map(([title, lines]) => (
        <section key={title} className="mt-10">
          <h2 className="display text-3xl leading-none">{title}</h2>
          {lines.map((line) => <p key={line} className="mt-3 text-pretty">{line}</p>)}
        </section>
      ))}
      {email && (
        <section className="mt-10">
          <h2 className="display text-3xl leading-none">{t.legal.contact}</h2>
          <p className="mt-3">{t.legal.write} <a href={`mailto:${email}`} className="text-link">{email}</a>.</p>
        </section>
      )}
    </article>
  );
}
