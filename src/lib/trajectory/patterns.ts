/**
 * Trajectory pattern generators. All inputs are in millimetres (UI units); output
 * positions are in metres in the UR base frame, which is what the backend stores
 * and the robot program (MoveL to p[x, y, z, rx, ry, rz]) expects.
 */

export interface Waypoint {
  x: number; // m
  y: number; // m
  z: number; // m
  roll: number; // rx, axis-angle (rad) - field names kept for the backend schema
  pitch: number; // ry
  yaw: number; // rz
}

export type Vec3 = { x: number; y: number; z: number }; // m
export type Orientation = { rx: number; ry: number; rz: number }; // axis-angle, rad

/** Tool pointing straight down (the orientation all tested trajectories use). */
export const TOOL_DOWN: Orientation = { rx: 0, ry: 3.11, rz: 0.04 };

export type PatternKind = "square" | "circle" | "raster" | "spiral" | "figure8" | "pickplace";

export interface PatternParams {
  center: Vec3; // m
  size: number; // mm - side (square), diameter (circle/spiral/figure8), width (raster), spacing (pick&place)
  depth: number; // mm - rectangle/raster second dimension
  points: number; // circle / figure8 / spiral resolution
  rows: number; // raster passes
  turns: number; // spiral
  drop: number; // mm - spiral height change (positive = descends)
  lift: number; // mm - pick & place approach height
  closed: boolean; // return to the start point at the end
}

export const DEFAULT_PARAMS: PatternParams = {
  center: { x: -0.19, y: -0.52, z: 0.2 },
  size: 120,
  depth: 120,
  points: 16,
  rows: 5,
  turns: 3,
  drop: 60,
  lift: 100,
  closed: true,
};

export interface PatternInfo {
  kind: PatternKind;
  label: string;
  description: string;
  /** Which parameters the form shows for this pattern. */
  fields: (keyof PatternParams)[];
  sizeLabel: string;
}

export const PATTERNS: PatternInfo[] = [
  {
    kind: "square",
    label: "Rectangle",
    description: "Four corners at one height",
    fields: ["size", "depth", "closed"],
    sizeLabel: "Width",
  },
  {
    kind: "circle",
    label: "Circle",
    description: "Evenly spaced points on a circle",
    fields: ["size", "points", "closed"],
    sizeLabel: "Diameter",
  },
  {
    kind: "raster",
    label: "Zigzag",
    description: "Back-and-forth passes, e.g. for spraying",
    fields: ["size", "depth", "rows"],
    sizeLabel: "Pass length",
  },
  {
    kind: "spiral",
    label: "Spiral",
    description: "Widening spiral, optionally descending",
    fields: ["size", "turns", "points", "drop"],
    sizeLabel: "Outer diameter",
  },
  {
    kind: "figure8",
    label: "Figure eight",
    description: "Smooth ∞ loop at one height",
    fields: ["size", "points"],
    sizeLabel: "Length",
  },
  {
    kind: "pickplace",
    label: "Pick & place",
    description: "Down-and-up at three stations",
    fields: ["size", "lift"],
    sizeLabel: "Station spacing",
  },
];

const mm = (v: number) => v / 1000;
const round = (v: number) => Math.round(v * 10000) / 10000; // 0.1 mm

export function toWaypoint(p: Vec3, o: Orientation): Waypoint {
  return { x: round(p.x), y: round(p.y), z: round(p.z), roll: o.rx, pitch: o.ry, yaw: o.rz };
}

/** Generate positions (m) for a pattern; orientation is applied by the caller. */
export function generatePattern(kind: PatternKind, prm: PatternParams): Vec3[] {
  const { x: cx, y: cy, z: cz } = prm.center;
  const n = Math.max(3, Math.round(prm.points));
  const pts: Vec3[] = [];

  switch (kind) {
    case "square": {
      const hw = mm(prm.size) / 2;
      const hd = mm(prm.depth) / 2;
      pts.push(
        { x: cx + hw, y: cy + hd, z: cz },
        { x: cx - hw, y: cy + hd, z: cz },
        { x: cx - hw, y: cy - hd, z: cz },
        { x: cx + hw, y: cy - hd, z: cz }
      );
      if (prm.closed) pts.push({ ...pts[0] });
      break;
    }
    case "circle": {
      const r = mm(prm.size) / 2;
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), z: cz });
      }
      if (prm.closed) pts.push({ ...pts[0] });
      break;
    }
    case "raster": {
      const w = mm(prm.size);
      const d = mm(prm.depth);
      const rows = Math.max(2, Math.round(prm.rows));
      for (let r = 0; r < rows; r++) {
        const y = cy - d / 2 + (d * r) / (rows - 1);
        const ends = [cx - w / 2, cx + w / 2];
        if (r % 2) ends.reverse();
        pts.push({ x: ends[0], y, z: cz }, { x: ends[1], y, z: cz });
      }
      break;
    }
    case "spiral": {
      const rMax = mm(prm.size) / 2;
      const rMin = Math.min(0.01, rMax / 4);
      const drop = mm(prm.drop);
      const total = Math.max(n, Math.round(prm.turns * 8)); // ≥ 8 points per turn
      for (let i = 0; i <= total; i++) {
        const t = i / total;
        const a = 2 * Math.PI * prm.turns * t;
        const r = rMin + (rMax - rMin) * t;
        pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), z: cz + drop / 2 - drop * t });
      }
      break;
    }
    case "figure8": {
      const a = mm(prm.size) / 2;
      for (let i = 0; i <= n; i++) {
        const t = (2 * Math.PI * i) / n;
        pts.push({ x: cx + a * Math.sin(t), y: cy + a * Math.sin(t) * Math.cos(t), z: cz });
      }
      break;
    }
    case "pickplace": {
      const s = mm(prm.size);
      const lift = mm(prm.lift);
      const stations = [
        { x: cx + s / 2, y: cy + s / 2 },
        { x: cx - s / 2, y: cy + s / 2 },
        { x: cx - s / 2, y: cy - s / 2 },
      ];
      for (const st of stations) {
        pts.push({ ...st, z: cz + lift }, { ...st, z: cz }, { ...st, z: cz + lift });
      }
      // return home at safe height via the middle station (no long low diagonal)
      pts.push({ ...stations[1], z: cz + lift }, { ...stations[0], z: cz + lift }, { ...stations[0], z: cz });
      break;
    }
  }
  return pts;
}

export function suggestName(kind: PatternKind, prm: PatternParams): string {
  const info = PATTERNS.find((p) => p.kind === kind)!;
  const dims =
    kind === "square" || kind === "raster" ? `${prm.size}x${prm.depth}mm` : `${prm.size}mm`;
  return `${info.label} ${dims}`;
}
