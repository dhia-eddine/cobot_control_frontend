import { Matrix4, Vector3 } from "three";
import {
  DIM, FACES, alongAxis, edgeAt, FIELD_SCALE, MAIN, partHalf, partHeight, sideDepth, sideHalf, sideNormal2, sideSlope, sideTop,
  type Face, type PartConfig, type PartKind, type Vec2,
} from "./parts";
import { GUN_LENGTH, partMatrix, timePlan, TRANSFER_EFFICIENCY, usedFaces, type GunConfig, type PaintPlan, type Stroke } from "./plan";

export interface PaintStats {
  usedMl: number; // left the nozzle
  onPartMl: number; // landed on the part
  coverage: number; // 0..1 - share of the faces to paint with at least half the target thickness
  faces: { face: Face; coverage: number }[]; // the same, per face
  thickness: number; // µm - average over the covered surface
  sprayS: number; // gun-on time
}

const N = 220;
/** Full cone: the glue follows a bell curve that is cut at the edge of the fan. */
const BELL = (Math.PI / 2) * (1 - Math.exp(-2));

/** Shape of one face on an N x N grid, in fractions of the part size. */
interface FaceShape {
  mask: Uint8Array; // 1 = part surface that counts for coverage
  solid: Uint8Array; // 1 = something to land on
  depth: Float32Array; // MAIN: height above the fixture. Sides: distance out from the part axis
  normal: Float32Array; // 3 per cell: along, second axis (MAIN: y, sides: outward), up
  cells: number;
}
const shapes = new Map<string, FaceShape>();

/** Grid coordinate -> fraction of the size. The grids of the sides start just below the fixture. */
const SIDE_FROM = -0.1;
const toU = (i: number) => ((i + 0.5) / N - 0.5) * FIELD_SCALE;
const toH = (j: number) => ((j + 0.5) / N) * FIELD_SCALE + SIDE_FROM;

function faceShape(kind: PartKind, face: Face, out: Vec2): FaceShape {
  const key = `${kind}|${face === MAIN ? "main" : out}`;
  const cached = shapes.get(key);
  if (cached) return cached;
  const f: FaceShape = {
    mask: new Uint8Array(N * N), solid: new Uint8Array(N * N), depth: new Float32Array(N * N), normal: new Float32Array(3 * N * N), cells: 0,
  };
  const top = sideTop(kind), half = sideHalf(kind, out);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, u = toU(i);
    let n: [number, number, number] = [0, 0, 1];
    if (face === MAIN) {
      const v = toU(j), h = partHeight(kind, u, v);
      f.solid[k] = 1; // beside the part the glue lands on the fixture
      f.depth[k] = h ?? 0;
      if (h !== null && kind === "pipe") n = [0, v / DIM.pipe.r, Math.sqrt(1 - (v / DIM.pipe.r) ** 2)];
      f.mask[k] = h !== null && n[2] > 0.5 ? 1 : 0; // the steep flanks of a pipe belong to its sides
    } else {
      const h = toH(j), d = h > top + 0.01 ? null : sideDepth(kind, u, h, out);
      if (d !== null) {
        n = sideSlope(kind, u, h, out);
        f.solid[k] = 1;
        f.depth[k] = d;
        f.mask[k] = Math.abs(u) <= half && n[1] > 0.5 ? 1 : 0;
      }
    }
    f.normal.set(n, 3 * k);
    f.cells += f.mask[k];
  }
  shapes.set(key, f);
  return f;
}

/** Wet glue film on every face of the part (and on the fixture around it). */
export class PaintField {
  static readonly N = N;
  readonly part: PartConfig;
  readonly gun: GunConfig;
  readonly faces: Face[];
  readonly extent: number; // m - side of the square grids
  readonly sideFrom: number; // m - height where the grids of the sides start
  /**
   * One texture with the faces stacked on each other, two bytes per cell: film relative to the target thickness
   * (128 = on target) and the depth of the painted surface, so surfaces hidden behind it stay clean.
   */
  readonly bytes = new Uint8Array(2 * N * N * FACES.length);
  readonly outward: Vec2[]; // outward normal per face
  private readonly film = FACES.map(() => new Float32Array(N * N)); // mm
  private readonly shape: FaceShape[];
  private readonly toPart: Matrix4;
  private readonly size: number;
  private readonly covered = FACES.map(() => 0);
  private coveredFilm = 0;
  private used = 0;
  private onPart = 0;
  private time = 0;

  /** @param faces the faces this job is meant to paint; coverage is measured on these */
  constructor(part: PartConfig, gun: GunConfig, faces: Face[] = [MAIN]) {
    this.part = part;
    this.gun = gun;
    this.faces = faces;
    this.size = part.size / 1000;
    this.extent = this.size * FIELD_SCALE;
    this.sideFrom = this.size * SIDE_FROM;
    this.toPart = partMatrix(part).invert();
    this.outward = FACES.map((f) => sideNormal2(part, f));
    this.shape = FACES.map((f) => faceShape(part.kind, f, this.outward[f]));
    this.reset();
  }

  reset() {
    for (const f of FACES) {
      this.film[f].fill(0);
      this.covered[f] = 0;
      const { depth, solid } = this.shape[f];
      for (let k = 0, b = 2 * N * N * f; k < N * N; k++, b += 2) {
        this.bytes[b] = 0;
        this.bytes[b + 1] = solid[k] ? Math.round((depth[k] + 0.5) * 255) : 0;
      }
    }
    this.coveredFilm = this.used = this.onPart = this.time = 0;
  }

  /** Spray for dt seconds. Nozzle position and direction are in the robot base frame. */
  spray(nozzle: Vector3, direction: Vector3, dt: number) {
    const ml = (this.gun.flow / 60) * dt;
    this.used += ml;
    this.time += dt;
    const p = nozzle.clone().applyMatrix4(this.toPart).divideScalar(this.size);
    const d = direction.clone().transformDirection(this.toPart);
    const tan = Math.tan((this.gun.fan * Math.PI) / 360);
    // mm of film on a surface square to the gun at distance 1 (part units)
    const strength = (ml * TRANSFER_EFFICIENCY * 1000) / (BELL * tan * tan * (this.size * 1000) ** 2);
    for (const f of FACES) {
      if (f === MAIN) this.sprayFace(f, p, d, tan, strength);
      else {
        // Same maths for every side, in its own axes: along, outward, up
        const n = this.outward[f], a = alongAxis(f);
        const turn = (v: Vector3) => new Vector3(v.x * a[0] + v.y * a[1], v.x * n[0] + v.y * n[1], v.z);
        this.sprayFace(f, turn(p), turn(d), tan, strength);
      }
    }
  }

  private sprayFace(f: Face, p: Vector3, d: Vector3, tan: number, strength: number) {
    // `out` = distance of the nozzle in front of the face, `slope` = how directly the gun points at it
    const out = f === MAIN ? p.z : p.y - edgeAt(this.part.kind, 0, this.outward[f]);
    const slope = f === MAIN ? -d.z : -d.y;
    const deep = f === MAIN ? 0 : 2 * partHalf(this.part.kind)[this.outward[f][1] ? 1 : 0]; // surfaces set back from the edge
    if (out + deep <= 0 || slope < 0.25) return; // pointing past this face
    // Box around the footprint on the face, generous enough for steps and slanted cones
    const shape = this.shape[f];
    const reach = (out + deep) / slope;
    const R = (reach * tan * 1.15) / Math.max(0.3, slope - tan * Math.sqrt(1 - Math.min(1, slope * slope)));
    const near = Math.max(0, out) / slope;
    const a0 = p.x + d.x * near, a1 = p.x + d.x * reach;
    const dv = f === MAIN ? d.y : d.z, pv = f === MAIN ? p.y : p.z;
    const b0 = pv + dv * near, b1 = pv + dv * reach;
    const c = N / FIELD_SCALE;
    const row0 = f === MAIN ? N / 2 : -SIDE_FROM * c;
    const i0 = Math.max(0, Math.floor((Math.min(a0, a1) - R) * c + N / 2)), i1 = Math.min(N - 1, Math.ceil((Math.max(a0, a1) + R) * c + N / 2));
    const j0 = Math.max(0, Math.floor((Math.min(b0, b1) - R) * c + row0)), j1 = Math.min(N - 1, Math.ceil((Math.max(b0, b1) + R) * c + row0));

    const { solid, mask, depth, normal } = shape;
    const film = this.film[f], bytes = this.bytes, page = 2 * N * N * f;
    const target = this.gun.target / 1000, enough = target / 2;
    const counts = this.faces.includes(f);
    const cellMm2 = ((FIELD_SCALE / N) * this.size * 1000) ** 2;
    const inv = 2 / (tan * tan);
    for (let j = j0; j <= j1; j++) {
      const w = f === MAIN ? toU(j) : toH(j);
      for (let i = i0; i <= i1; i++) {
        const k = j * N + i;
        if (!solid[k]) continue;
        const x = toU(i) - p.x;
        const y = (f === MAIN ? w : depth[k]) - p.y;
        const z = (f === MAIN ? depth[k] : w) - p.z;
        const along = x * d.x + y * d.y + z * d.z; // distance along the gun axis
        if (along <= 0.02) continue;
        const t2 = (x * x + y * y + z * z) / (along * along) - 1; // tan² of the angle off the axis
        if (t2 > tan * tan) continue;
        const nx = normal[3 * k], ny = normal[3 * k + 1], nz = normal[3 * k + 2];
        const facing = -(x * nx + y * ny + z * nz) / along;
        if (facing <= 0) continue; // seen from behind
        const add = (strength * Math.exp(-t2 * inv) * facing) / (along * along);
        const before = film[k], after = before + add;
        film[k] = after;
        bytes[page + 2 * k] = Math.min(255, (after / target) * 128);
        if (!mask[k]) continue;
        this.onPart += (add * cellMm2) / Math.max(0.5, f === MAIN ? nz : ny) / 1000;
        if (!counts || after < enough) continue;
        if (before < enough) {
          this.covered[f]++;
          this.coveredFilm += after;
        } else this.coveredFilm += add;
      }
    }
  }

  stats(): PaintStats {
    const sum = (g: (f: Face) => number) => this.faces.reduce<number>((n, f) => n + g(f), 0);
    const cells = sum((f) => this.shape[f].cells), covered = sum((f) => this.covered[f]);
    return {
      usedMl: this.used,
      onPartMl: this.onPart,
      coverage: cells ? covered / cells : 0,
      faces: this.faces.map((f) => ({ face: f, coverage: this.covered[f] / (this.shape[f].cells || 1) })),
      thickness: covered ? (this.coveredFilm / covered) * 1000 : 0,
      sprayS: this.time,
    };
  }
}

/** Advance a plan from t0 to t1, painting on the way in steps of about 4 mm. */
export function sprayAlong(field: PaintField, timed: ReturnType<typeof timePlan>, t0: number, t1: number, step = 0.05) {
  const n = Math.max(1, Math.ceil((t1 - t0) / step));
  const dt = (t1 - t0) / n;
  const axis = new Vector3();
  for (let i = 0; i < n; i++) {
    const s = timed.at(t0 + (i + 0.5) * dt);
    if (!s.spraying) continue;
    axis.set(0, 0, 1).applyQuaternion(s.quaternion);
    field.spray(s.position.addScaledVector(axis, GUN_LENGTH), axis, dt);
  }
}

/** Glue use and coverage of a whole job, without drawing anything. */
export function estimatePaint(part: PartConfig, gun: GunConfig, plan: Pick<PaintPlan, "waypoints" | "spray">, strokes: Stroke[]): PaintStats {
  const used = usedFaces(strokes);
  const field = new PaintField(part, gun, used.length ? used : [MAIN]);
  if (plan.waypoints.length > 1) {
    const timed = timePlan(plan);
    sprayAlong(field, timed, 0, timed.duration, 0.2); // 16 mm steps: well inside the spray spot
  }
  return field.stats();
}

/** "18.4 mL" or "2.35 L" */
export function formatVolume(litres: number): string {
  const ml = litres * 1000;
  if (Math.abs(ml) >= 999.5) return `${litres.toFixed(2)} L`;
  return `${ml.toFixed(ml < 100 && ml > 0 ? 1 : 0)} mL`;
}
