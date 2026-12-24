"use client";
import { cn } from "@/lib/utils";

/** One of a few: the words themselves, and a line under the one that counts. */
export function Choice<T extends string>({ label, value, onChange, options, className }: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: React.ReactNode }[];
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("-ml-2.5 flex max-w-full overflow-x-auto [scrollbar-width:none]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("h-10 shrink-0 whitespace-nowrap rounded-[4px] px-2.5 text-base font-semibold outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", value === o.value ? "underline decoration-[3px] underline-offset-[7px]" : "text-muted-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
