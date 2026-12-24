"use client";
import { cn } from "@/lib/utils";

/** Two to four choices of equal weight, side by side. */
export function Segmented<T extends string>({ label, value, onChange, options, className }: {
  label: string;
  value: T | null;
  onChange: (value: T) => void;
  options: readonly { value: T; label: React.ReactNode; disabled?: boolean; title?: string }[];
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid auto-cols-fr grid-flow-col gap-1 rounded-[4px] bg-secondary p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn("flex min-h-10 items-center justify-center gap-1.5 rounded-[3px] px-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 [&_svg]:size-4", value === o.value ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A choice with a picture, for a grid of them. */
export function Tile({ active, onClick, icon, title, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; title?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn("flex flex-col items-center gap-1.5 rounded-[4px] px-2 py-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-6 [&_svg]:stroke-[1.6]", active ? "bg-foreground text-background" : "bg-secondary hover:bg-accent hover:ring-1 hover:ring-input")}
    >
      {icon}
      {children}
    </button>
  );
}
