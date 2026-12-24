"use client";
import { useEffect, type ReactNode } from "react";

/** A page that is read or filled in, as opposed to the robot's page and the editor, which fill the window. */
export function Page({ title, description, actions, narrow, children }: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  narrow?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    if (typeof title === "string") document.title = `${title} · Cobot Control`;
  }, [title]);
  return (
    <div className={`mx-auto px-4 pb-16 pt-6 sm:px-6 sm:pt-10 ${narrow ? "max-w-2xl" : "max-w-6xl"}`}>
      <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="type-wide -ml-[0.04em] break-words text-5xl font-extrabold leading-[0.95] tracking-[-0.03em] sm:text-7xl">{title}</h1>
          {description && <p className="mt-4 text-lg text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  );
}
