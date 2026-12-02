import type { ReactNode } from "react";

export function EditorialArticle({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-6">
      <header className="border-b border-outline pb-5">
        <span className="font-label text-[11px] uppercase tracking-widest text-tertiary">
          {eyebrow}
        </span>
        <h1 className="font-headline text-3xl sm:text-4xl text-on-surface mt-1">
          {title}
        </h1>
        {subtitle && (
          <p className="font-body text-sm text-on-surface-variant mt-2 leading-relaxed">
            {subtitle}
          </p>
        )}
      </header>
      <div className="flex flex-col gap-5 font-body text-sm text-on-surface leading-relaxed">
        {children}
      </div>
    </article>
  );
}
