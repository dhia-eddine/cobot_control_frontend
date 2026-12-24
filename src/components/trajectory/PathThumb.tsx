import { useMemo } from "react";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";

const W = 320, H = 176, PAD = 26;
const COS = Math.cos(Math.PI / 6), SIN = Math.sin(Math.PI / 6);

/** The path of the tool, drawn from its points: seen from above at an angle, standing on its curtain like on the stage. */
export function PathThumb({ trajectory, className }: { trajectory: Trajectory; className?: string }) {
  const { path, curtain, foot, sprayed, start, end } = useMemo(() => {
    const points = trajectory.configuration;
    if (!points.length) return { path: "", curtain: "", foot: "", sprayed: "", start: null, end: null };
    const zs = points.map((p) => p.z), low = Math.min(...zs);
    const span = Math.max(...["x", "y"].map((a) => Math.max(...points.map((p) => p[a as "x"])) - Math.min(...points.map((p) => p[a as "x"]))), 0.02);
    const table = low - span * 0.34; // the curtain is as long as the path is wide, not as high as the arm holds it
    const project = (x: number, y: number, z: number): [number, number] => [(x - y) * COS, -(x + y) * SIN - z];
    const top = points.map((p) => project(p.x, p.y, p.z));
    const floor = points.map((p) => project(p.x, p.y, table));
    const all = [...top, ...floor];
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 1e-3), (H - 2 * PAD) / Math.max(y1 - y0, 1e-3), 900);
    const fit = ([x, y]: [number, number]): [number, number] => [W / 2 + (x - (x0 + x1) / 2) * scale, H / 2 + (y - (y0 + y1) / 2) * scale];
    const text = (p: [number, number]) => fit(p).map((v) => v.toFixed(1)).join(",");
    const line = (ps: [number, number][]) => `M${ps.map(text).join("L")}`;
    const spray = trajectory.paint?.spray ?? [];
    return {
      path: line(top),
      curtain: top.slice(1).map((p, i) => `M${text(top[i])}L${text(p)}L${text(floor[i + 1])}L${text(floor[i])}Z`).join(""),
      foot: line(floor),
      // The gun is on during the move to a point that has it on
      sprayed: top.map((p, i) => (i && spray[i] ? `M${text(top[i - 1])}L${text(p)}` : "")).join(""),
      start: fit(top[0]),
      end: fit(top[top.length - 1]),
    };
  }, [trajectory]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className={className} fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={curtain} className="fill-brand" fillOpacity={sprayed ? 0.05 : 0.12} />
      <path d={foot} stroke="currentColor" strokeOpacity={0.2} strokeWidth={1.5} />
      <path d={path} className={sprayed ? "stroke-foreground" : "stroke-brand"} strokeOpacity={sprayed ? 0.3 : 1} strokeWidth={sprayed ? 1 : 2.5} />
      {sprayed && <path d={sprayed} stroke={trajectory.paint!.gun.color} strokeWidth={3.5} />}
      {end && <rect x={end[0] - 4} y={end[1] - 4} width={8} height={8} className="fill-foreground" />}
      {start && <circle cx={start[0]} cy={start[1]} r={4.5} className="fill-foreground" />}
    </svg>
  );
}
