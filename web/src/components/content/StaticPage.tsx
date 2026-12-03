export function StaticPage({ eyebrow, title, intro, children, updated }: {
  eyebrow?: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
  updated?: string;
}) {
  return (
    <article className="container-page max-w-3xl py-14">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 className="text-4xl font-semibold sm:text-5xl">{title}</h1>
      {intro && <p className="mt-5 text-lg leading-8 text-ink-soft">{intro}</p>}
      {updated && <p className="mt-3 text-xs text-muted">Last updated: {updated}</p>}
      <div className="prose-page mt-8">{children}</div>
    </article>
  );
}
