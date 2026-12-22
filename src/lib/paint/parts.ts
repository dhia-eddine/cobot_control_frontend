/**
 * Parts that can be placed in front of the spray gun. Part frame: origin at the centre of the footprint,
 * Z out of the fixture, metres. The MAIN face is the big one, seen along Z; four sides are seen square to Z.
 * Lying flat, MAIN is the top. Standing up, MAIN is the front.
 */
export type PartKind = "plate" | "gear" | "flange" | "bracket" | "pipe" | "housing";

export interface PartConfig {
  kind: PartKind;
  size: number; // mm - overall length / diameter
  x: number; // m - centre, robot base frame
  y: number; // m
  z: number; // m - fixture height (the part rests on it)
  rotation: number; // deg around the vertical; the front looks along -Y at 0
  mount?: "flat" | "upright"; // default flat
}

export const MAIN = 0;
/** MAIN, then the sides: 1 = front (flat) or top (standing), 2 = opposite of 1, 3 = right, 4 = left. */
export type Face = 0 | 1 | 2 | 3 | 4;
export const SIDES: Face[] = [1, 2, 3, 4];
export const FACES: Face[] = [MAIN, ...SIDES];
export type Vec2 = [number, number];

/** Outward normal of a side in the part's XY plane. */
export function sideNormal2(p: Pick<PartConfig, "mount">, f: Face): Vec2 {
  const first = p.mount === "upright" ? 1 : -1;
  return f === 1 ? [0, first] : f === 2 ? [0, -first] : f === 3 ? [1, 0] : [-1, 0];
}
/** Direction in which positions along a side are counted. */
export const alongAxis = (f: Face): Vec2 => (f === 3 || f === 4 ? [0, 1] : [1, 0]);
export const oppositeSides = (a: Face, b: Face) => a !== b && a > 0 && b > 0 && (a > 2) === (b > 2);

export const faceLabel = (p: Pick<PartConfig, "mount">, f: Face) =>
  (p.mount === "upright" ? ["Front", "Top", "Bottom", "Right", "Left"] : ["Top", "Front", "Back", "Right", "Left"])[f];

export const PARTS: { kind: PartKind; label: string; hint: string }[] = [
  { kind: "gear", label: "Gear", hint: "Spur gear with hub and bore" },
  { kind: "plate", label: "Plate", hint: "Flat sheet with corner holes" },
  { kind: "flange", label: "Flange", hint: "Disc with a bolt circle" },
  { kind: "bracket", label: "Bracket", hint: "Slotted base with an upright edge" },
  { kind: "pipe", label: "Pipe", hint: "Tube lying on its side" },
  { kind: "housing", label: "Housing", hint: "Gearbox cover with a boss" },
];
export const partLabel = (k: PartKind) => PARTS.find((p) => p.kind === k)?.label ?? k;

/** Turn (deg) that points the front of a part at the robot. At rotation 0 the front looks along -Y. */
export function facingRobot(x: number, y: number): number {
  const deg = Math.round((Math.atan2(-x, y) * 180) / Math.PI);
  return deg <= -180 ? deg + 360 : deg;
}
export const facesRobot = (p: PartConfig) => p.rotation === facingRobot(p.x, p.y);

/** Good starting places for parts up to 200 mm: the arm can paint every free side there. */
export const defaultPlace = (mount: "flat" | "upright") =>
  mount === "upright" ? { x: -0.3, y: -0.86, z: 0.18 } : { x: 0, y: -0.65, z: 0.2 };
export const DEFAULT_PART: PartConfig = { kind: "gear", size: 200, ...defaultPlace("flat"), rotation: 180, mount: "flat" };

export const GEAR_TEETH = 24;
/** Dimensions as fractions of the size, shared by the surface maths and the 3D geometry. */
export const DIM = {
  plate: { w: 0.7, t: 0.035, corner: 0.05, hole: 0.028, holeInset: 0.09 },
  gear: { root: 0.44, tip: 0.5, rim: 0.37, hub: 0.15, bore: 0.075, t: 0.14, web: 0.09 },
  flange: { t: 0.08, hub: 0.24, hubT: 0.15, bore: 0.13, bolts: 8, boltR: 0.375, hole: 0.032 },
  bracket: { w: 0.62, t: 0.045, wallT: 0.05, wallH: 0.17, slotL: 0.2, slotW: 0.05 },
  pipe: { r: 0.17 },
  housing: { w: 0.72, t: 0.22, corner: 0.09, boss: 0.2, bossT: 0.27, bore: 0.1, bolt: 0.028, boltT: 0.24, inset: 0.085 },
} as const;

/** Tooth outline: radius (fraction of size) at an angle. */
export function gearRadius(angle: number): number {
  const { root, tip } = DIM.gear;
  const u = (((angle * GEAR_TEETH) / (2 * Math.PI)) % 1 + 1) % 1; // position inside one tooth pitch
  const v = Math.abs(u - 0.5) * 2; // 0 = tooth centre, 1 = gap centre
  return v < 0.32 ? tip : v > 0.62 ? root : tip + ((root - tip) * (v - 0.32)) / 0.3;
}

const inRoundRect = (x: number, y: number, hx: number, hy: number, r: number) => {
  const dx = Math.abs(x) - (hx - r), dy = Math.abs(y) - (hy - r);
  return dx <= r && dy <= r && (dx <= 0 || dy <= 0 || dx * dx + dy * dy <= r * r);
};

/** Half extents of the footprint as fractions of the size. */
export function partHalf(kind: PartKind): [number, number] {
  switch (kind) {
    case "plate": return [0.5, DIM.plate.w / 2];
    case "bracket": return [0.5, DIM.bracket.w / 2];
    case "pipe": return [0.5, DIM.pipe.r];
    case "housing": return [0.5, DIM.housing.w / 2];
    default: return [0.5, 0.5];
  }
}

/** Height of the top surface at (u, v), or null where there is no material. All values are fractions of the size. */
export function partHeight(kind: PartKind, u: number, v: number): number | null {
  switch (kind) {
    case "plate": {
      const p = DIM.plate;
      if (!inRoundRect(u, v, 0.5, p.w / 2, p.corner)) return null;
      return Math.hypot(Math.abs(u) - (0.5 - p.holeInset), Math.abs(v) - (p.w / 2 - p.holeInset)) < p.hole ? null : p.t;
    }
    case "gear": {
      const g = DIM.gear;
      const r = Math.hypot(u, v);
      if (r < g.bore || r > gearRadius(Math.atan2(v, u))) return null;
      return r < g.hub || r > g.rim ? g.t : g.web;
    }
    case "flange": {
      const f = DIM.flange;
      const r = Math.hypot(u, v);
      if (r < f.bore || r > 0.5) return null;
      if (r < f.hub) return f.hubT;
      const step = (2 * Math.PI) / f.bolts;
      const t = Math.round(Math.atan2(v, u) / step) * step;
      return Math.hypot(u - f.boltR * Math.cos(t), v - f.boltR * Math.sin(t)) < f.hole ? null : f.t;
    }
    case "bracket": {
      const b = DIM.bracket;
      if (Math.abs(u) > 0.5 || Math.abs(v) > b.w / 2) return null;
      if (v > b.w / 2 - b.wallT) return b.wallH;
      return inRoundRect(Math.abs(u) - 0.27, v + 0.03, b.slotL / 2, b.slotW / 2, b.slotW / 2) ? null : b.t;
    }
    case "pipe": {
      const { r } = DIM.pipe;
      return Math.abs(u) > 0.5 || Math.abs(v) >= r ? null : r + Math.sqrt(r * r - v * v);
    }
    case "housing": {
      const h = DIM.housing;
      if (!inRoundRect(u, v, 0.5, h.w / 2, h.corner)) return null;
      const r = Math.hypot(u, v);
      if (r < h.boss) return r < h.bore ? null : h.bossT;
      return Math.hypot(Math.abs(u) - (0.5 - h.inset), Math.abs(v) - (h.w / 2 - h.inset)) < h.bolt ? h.boltT : h.t;
    }
  }
}

const MAX_TILT = (35 * Math.PI) / 180; // keeps the arm and gun clear of the fixture

/**
 * Surface the gun follows: like a painter, it glides over holes, slots and small steps
 * instead of copying them. Curved parts tilt the gun to stay square to the surface.
 */
export function partGuide(kind: PartKind, u: number, v: number): { h: number; n: [number, number, number] } {
  const up: [number, number, number] = [0, 0, 1];
  switch (kind) {
    case "pipe": {
      const { r } = DIM.pipe;
      const vc = Math.max(-r * 0.95, Math.min(r * 0.95, v));
      const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, Math.asin(vc / r)));
      return { h: r + Math.sqrt(r * r - vc * vc), n: [0, Math.sin(tilt), Math.cos(tilt)] };
    }
    case "flange": return { h: DIM.flange.t, n: up };
    default: return { h: DIM[kind].t, n: up };
  }
}

/** Highest point above the fixture. */
export function partTop(kind: PartKind): number {
  if (kind === "flange") return DIM.flange.hubT;
  return kind === "housing" ? DIM.housing.bossT : sideTop(kind);
}
/** The painted area is tracked on a square this much larger than the part. */
export const FIELD_SCALE = 1.35;
/** Half width and height (m) of the fixture plate the part sits on. */
export function fixtureHalf(p: PartConfig): [number, number] {
  const S = p.size / 1000;
  const [hu, hv] = partHalf(p.kind);
  return [Math.min(FIELD_SCALE * S, 2 * hu * S + 0.07) / 2, Math.min(FIELD_SCALE * S, 2 * hv * S + 0.07) / 2];
}

// --- Sides: position along the side and height above the fixture, fractions of the size. ---
// `n` is the outward normal of the side (see sideNormal2).

export const isRound = (k: PartKind) => k === "gear" || k === "flange";
const isLong = (n: Vec2) => n[1] !== 0; // side runs along X

/** Half width of a side. On round parts the four sides share the rim, a quarter each. */
export function sideHalf(kind: PartKind, n: Vec2): number {
  return isRound(kind) ? 0.36 : partHalf(kind)[isLong(n) ? 0 : 1];
}
export function sideTop(kind: PartKind): number {
  if (kind === "pipe") return 2 * DIM.pipe.r;
  return kind === "bracket" ? DIM.bracket.wallH : DIM[kind].t;
}

/** Distance from the part axis to the edge between MAIN and the side. */
export function edgeAt(kind: PartKind, along: number, n: Vec2): number {
  if (isRound(kind)) return Math.sqrt(Math.max(0, 0.25 - Math.min(0.46, Math.abs(along)) ** 2));
  return partHalf(kind)[isLong(n) ? 1 : 0];
}

/** Distance along `n` to the first material met when looking at the side, or null. */
export function sideDepth(kind: PartKind, along: number, h: number, n: Vec2): number | null {
  if (h < 0) return null;
  if (kind === "pipe") {
    const { r } = DIM.pipe;
    if (isLong(n)) return Math.abs(along) > 0.5 || h > 2 * r ? null : Math.sqrt(Math.max(0, r * r - (h - r) ** 2));
    const d = Math.hypot(along, h - r); // open end
    return d > r || d < r * 0.82 ? null : 0.5;
  }
  const half = partHalf(kind)[isLong(n) ? 1 : 0];
  for (let t = half; t >= -half; t -= 0.004) {
    const top = isLong(n) ? partHeight(kind, along, n[1] * t) : partHeight(kind, n[0] * t, along);
    if (top !== null && top >= h) return t;
  }
  return null;
}

/** True surface normal on a side (teeth are smoothed out): [along, outward, up]. */
export function sideSlope(kind: PartKind, along: number, h: number, n: Vec2): [number, number, number] {
  if (kind === "pipe" && isLong(n)) {
    const { r } = DIM.pipe;
    return [0, Math.sqrt(Math.max(0, 1 - ((h - r) / r) ** 2)), (h - r) / r];
  }
  if (!isRound(kind)) return [0, 1, 0];
  const x = Math.max(-1, Math.min(1, along / 0.5));
  return [x, Math.sqrt(1 - x * x), 0];
}

/**
 * Distance along `n` of the surface the gun follows. On gears and flanges it follows the curve but keeps facing
 * straight on: turning with the curve would swing the arm wide, slow the nozzle down and pile up glue.
 */
export function sideGuide(kind: PartKind, along: number, h: number, n: Vec2): number {
  if (kind === "pipe" && isLong(n)) return sideDepth(kind, 0, Math.max(0, Math.min(2 * DIM.pipe.r, h)), n)!;
  const b = DIM.bracket;
  if (kind === "bracket" && n[1] < 0 && h > b.t) return b.wallT - b.w / 2; // the upright edge, behind the base
  return edgeAt(kind, along, n);
}
