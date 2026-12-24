"use client";
import { useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const N = 28; // points of the surface
const PAD = 14; // px that the surface can swing up

/** Glue in a tank, seen from the side. It lies still until somebody stirs it, or its level changes. `level`: 0 to 1. */
export function Liquid({ level, color, className, children }: { level: number; color: string; className?: string; /** Lies in the glue, cut off at its surface. */ children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const surface = useRef<SVGPathElement>(null);
  const wave = useRef({ y: new Float32Array(N), v: new Float32Array(N), id: 0 });
  const pct = Math.max(0, Math.min(1, level)) * 100;

  const draw = useCallback(() => {
    const { y } = wave.current;
    const at = Array.from(y, (h, i) => [((i / (N - 1)) * 100).toFixed(2), (PAD + h).toFixed(2)]);
    surface.current?.setAttribute("d", `M0,${PAD * 2}L${at.map((p) => p.join(",")).join("L")}L100,${PAD * 2}Z`);
  }, []);
  /** Lets the surface swing until it has settled. */
  const run = useCallback(() => {
    const w = wave.current;
    if (w.id) return;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.03, (now - last) / 1000);
      last = now;
      let energy = 0;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < N; i++) {
          const left = w.y[Math.max(0, i - 1)], right = w.y[Math.min(N - 1, i + 1)];
          w.v[i] += ((left + right - 2 * w.y[i]) * 900 - w.y[i] * 26 - w.v[i] * 2.1) * (dt / 2);
        }
        for (let i = 0; i < N; i++) {
          w.y[i] = Math.max(-PAD, Math.min(PAD, w.y[i] + w.v[i] * (dt / 2)));
          energy = Math.max(energy, Math.abs(w.y[i]) + Math.abs(w.v[i]) * 0.05);
        }
      }
      draw();
      w.id = energy > 0.08 ? requestAnimationFrame(step) : 0;
    };
    w.id = requestAnimationFrame(step);
  }, [draw]);
  const push = useCallback(
    (x: number, force: number) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const { v } = wave.current;
      for (let i = 0; i < N; i++) v[i] += force * Math.exp(-(((i / (N - 1) - x) * 5) ** 2));
      run();
    },
    [run]
  );

  const before = useRef<number | null>(null);
  useEffect(() => {
    draw();
    // It is poured in, or runs out
    if (before.current === null || Math.abs(before.current - level) > 0.004) push(0.3, before.current === null ? 90 : 220);
    before.current = level;
  }, [level, draw, push]);
  useEffect(() => {
    const w = wave.current;
    return () => {
      cancelAnimationFrame(w.id);
      w.id = 0;
    };
  }, []);

  return (
    <div
      ref={box}
      className={cn("absolute inset-0 overflow-hidden", className)}
      onPointerMove={(e) => {
        const r = box.current!.getBoundingClientRect();
        push((e.clientX - r.left) / r.width, Math.max(-60, Math.min(60, e.movementY * 5 + Math.abs(e.movementX) * 2)));
      }}
    >
      {pct > 0 && (
        <div className="absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-out" style={{ height: `${pct}%`, color }}>
          <svg viewBox={`0 0 100 ${PAD * 2}`} preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 w-full" style={{ height: PAD * 2, top: -PAD }}>
            <path ref={surface} fill="currentColor" />
          </svg>
          <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: PAD - 1, background: color }} />
          <div className="absolute inset-0 overflow-hidden">{children}</div>
        </div>
      )}
    </div>
  );
}
