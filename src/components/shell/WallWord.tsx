"use client";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** All ways to break a text into at most `most` lines. */
function breaks(text: string, most: number): string[][] {
  const words = text.split(" ");
  if (words.length === 1 || most === 1) return [[text]];
  const out: string[][] = [[text]];
  for (let i = 1; i < words.length; i++) {
    for (const rest of breaks(words.slice(i).join(" "), most - 1)) out.push([words.slice(0, i).join(" "), ...rest]);
  }
  return out;
}

const LEADING = 0.84;

/** Words as large as the space allows, broken where that makes them largest. Painted on the wall behind the arm. */
export function WallWord({ text, max = 340, lines = 3, className }: { text: string; max?: number; lines?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ size: number; lines: string[] } | null>(null);
  const options = useMemo(() => breaks(text, lines), [text, lines]);

  useLayoutEffect(() => {
    const el = box.current!;
    const probe = document.createElement("span");
    probe.className = "type-wide font-extrabold";
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;font-size:100px;letter-spacing:-0.035em";
    const measure = () => {
      el.append(probe);
      const wide = (t: string) => {
        probe.textContent = t;
        return probe.getBoundingClientRect().width / 100;
      };
      const [w, h] = [el.clientWidth, el.clientHeight];
      let best = { size: 0, lines: [text] };
      for (const o of options) {
        const size = Math.min(max, w / Math.max(...o.map(wide)), h / (o.length * LEADING + 0.12));
        if (size > best.size * 1.04) best = { size, lines: o };
      }
      probe.remove();
      setFit(best);
    };
    measure();
    void document.fonts?.ready.then(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, options, max]);

  return (
    <div ref={box} aria-hidden className={cn("relative", className)}>
      {fit && fit.size > 0 && (
        <p key={text} className="type-wide font-extrabold" style={{ fontSize: fit.size, lineHeight: LEADING, letterSpacing: "-0.035em", marginLeft: "-0.045em" }}>
          {fit.lines.map((l, i) => (
            <span key={i} className="block overflow-visible whitespace-nowrap">
              <span className="word-in inline-block" style={{ animationDelay: `${i * 60}ms` }}>
                {l}
              </span>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
