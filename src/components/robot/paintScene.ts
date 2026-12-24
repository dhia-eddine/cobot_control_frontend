import * as THREE from "three";
import { PaintField, sprayAlong, type PaintStats } from "@/lib/paint/deposit";
import { HOME_JOINTS } from "@/lib/paint/clearance";
import { solveIK } from "@/lib/paint/ik";
import {
  alongAxis, isRound, MAIN, partHeight, SIDES, sideDepth, sideHalf, sideNormal2, type Face, type PartConfig,
} from "@/lib/paint/parts";
import {
  buildPlan, faceOf, guidePoint, GUN_LENGTH, partMatrix, sidePoint, surfaceCrossing, timePlan, usedFaces, waypointQuaternion,
  type GunConfig, type PaintPlan, type Stroke, type StrokePoint, type TimedPlan,
} from "@/lib/paint/plan";
import { arrivalTimes } from "@/lib/trajectory/timing";
import { createPartMesh, type PartMesh } from "./partMesh";
import type { SimState } from "@/components/stage/motion";
import { pairsOf, thickLine } from "@/components/stage/path";
import { asMark } from "@/components/stage/studio";
import { createSprayGun } from "./sprayGun";
import type { RobotModel } from "./ur10eModel";

export type { SimState };
export interface PaintHud extends PaintStats {
  state: SimState;
  spraying: boolean;
  progress: number; // 0..1
}
/** What the robot bridge reports about the gun during a real run. */
export interface LiveGun {
  on: boolean;
  run: number; // identifies the run, 0 = none
  /** The point the arm is moving to, from 1. */
  point?: number;
}

const STROKE = 0x00b3a4;
const PREVIEW = 0x2f6bff;
const RESERVOIR_ML = 60; // the small vessel on the gun; only for the level animation

/** Everything paint-related in the 3D scene: part, strokes, spray gun, simulation and wet film. */
export function createPaintScene(model: RobotModel) {
  const group = new THREE.Group();
  model.baseFrame.add(group);
  const partFrame = new THREE.Group();
  partFrame.matrixAutoUpdate = false;
  group.add(partFrame);
  const strokeGroup = new THREE.Group();
  partFrame.add(strokeGroup);
  const travelGroup = new THREE.Group();
  group.add(travelGroup);
  const gun = createSprayGun();
  model.tool.add(gun.root);

  let part: PartConfig | null = null;
  let cfg: GunConfig | null = null;
  let strokes: Stroke[] = [];
  let field: PaintField | null = null;
  let mesh: PartMesh | null = null;
  let timed: TimedPlan | null = null;
  let plan: Pick<PaintPlan, "waypoints" | "spray"> | null = null;
  let state: SimState = "idle";
  let time = 0;
  let ready: number[] | null = null; // where the arm waits
  let speed = 1;
  let spraying = false;
  let liveRun = 0;
  let fieldKey = "";
  let appear = 1;
  let jump = false; // the arm has to be placed where the job is now
  const lastLive = new THREE.Vector3();
  let hasLastLive = false;
  const ink = new THREE.Color(0x101617);
  let moving = false;
  let wasMoving = true;

  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(1, 1, 1);
  const axis = new THREE.Vector3(), mat = new THREE.Matrix4(), inv = new THREE.Matrix4();

  const clear = (g: THREE.Group) => {
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material) (m.material as THREE.Material).dispose();
    });
    g.clear();
  };

  /** Stroke point on the visible surface, just above it (part frame, m). */
  const onSurface = (p: StrokePoint) => {
    const S = part!.size / 1000;
    const { at, n } = guidePoint(part!, p), f = faceOf(p);
    if (f === MAIN) at.z = partHeight(part!.kind, p[0], p[1]) ?? at.z;
    else {
      const out = sideDepth(part!.kind, p[0], p[1], sideNormal2(part!, f));
      if (out !== null) at.copy(sidePoint(part!, f, p[0], out, p[1]));
    }
    return at.multiplyScalar(S).addScaledVector(n, 0.0022);
  };
  /** Dense enough to follow steps and curves. */
  const surfaceLine = (raw: Stroke) => {
    // A line over the edge is drawn down to the edge on both faces
    const s = raw.flatMap((p, i): Stroke => (i ? [...surfaceCrossing(part!, raw[i - 1], p), p] : [p]));
    const pts: THREE.Vector3[] = [onSurface(s[0])];
    for (let i = 1; i < s.length; i++) {
      if (faceOf(s[i]) !== faceOf(s[i - 1])) {
        pts.push(onSurface(s[i]));
        continue;
      }
      const n = Math.max(1, Math.ceil(Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]) / 0.012));
      for (let k = 1; k <= n; k++) {
        pts.push(onSurface([s[i - 1][0] + ((s[i][0] - s[i - 1][0]) * k) / n, s[i - 1][1] + ((s[i][1] - s[i - 1][1]) * k) / n, faceOf(s[i])]));
      }
    }
    return pts;
  };

  function drawStroke(s: Stroke, color: THREE.ColorRepresentation, preview = false) {
    const basic = () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: preview ? 0.6 : 0.95 });
    const dot = (p: THREE.Vector3, r: number) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), basic());
      m.position.copy(p);
      strokeGroup.add(m);
    };
    if (s.length === 1) return dot(onSurface(s[0]), 0.0045);
    const pts = surfaceLine(s);
    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) curve.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    strokeGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(900, pts.length * 3), 0.0014, 6), basic()));
    dot(pts[0], 0.004);
    // Arrow head: spraying direction
    const tip = pts[pts.length - 1], dir = tip.clone().sub(pts[Math.max(0, pts.length - 3)]);
    if (dir.lengthSq() > 1e-10) {
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.012, 16), basic());
      arrow.position.copy(tip);
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      strokeGroup.add(arrow);
    }
  }

  function redraw(preview?: Stroke) {
    clear(strokeGroup);
    if (!part) return;
    strokes.forEach((s) => drawStroke(s, STROKE));
    if (preview?.length) drawStroke(preview, PREVIEW, true);
    asMark(strokeGroup);
  }

  /** Nozzle path between strokes (gun off), dashed. */
  function drawTravel() {
    clear(travelGroup);
    if (!plan) return;
    const nozzle = plan.waypoints.map((w) => {
      axis.set(0, 0, 1).applyQuaternion(waypointQuaternion(w, quat));
      return new THREE.Vector3(w.x, w.y, w.z).addScaledVector(axis, GUN_LENGTH);
    });
    const pieces = (on: boolean) => nozzle.slice(1).flatMap((p, i) => (plan!.spray[i + 1] === on ? pairsOf([nozzle[i], p]) : []));
    const [sprayed, travelled] = [pieces(true), pieces(false)];
    if (sprayed.length) travelGroup.add(thickLine(sprayed, { color: ink, width: 1.5, opacity: 0.55 }));
    if (travelled.length) travelGroup.add(thickLine(travelled, { color: ink, width: 1.5, opacity: 0.35, dash: 0.007 }));
    asMark(travelGroup);
  }

  function resetFilm() {
    field?.reset();
    mesh?.refresh();
    gun.setLevel(1);
    hasLastLive = false;
  }

  function stop() {
    state = "idle";
    time = 0;
    spraying = false;
  }

  /** Where the arm waits: above the start of the job, or above the part. */
  function readyJoints(): number[] | null {
    const w = (plan ?? buildPlan(part!, cfg!, [[[0, 0], [0.01, 0]]])).waypoints[0];
    return solveIK(mat.compose(pos.set(w.x, w.y, w.z + 0.02), waypointQuaternion(w, quat), scl), HOME_JOINTS);
  }

  return {
    group,
    get active() {
      return !!part;
    },
    get simulating() {
      return state !== "idle";
    },

    /**
     * Set or clear the job. Changing the part or the gun removes the simulated film.
     * `saved` = the path stored with a trajectory; without it the path is planned from the strokes.
     */
    setJob(job: { part: PartConfig; gun: GunConfig; strokes: Stroke[] } | null, saved?: Pick<PaintPlan, "waypoints" | "spray"> | null) {
      gun.setVisible(!!job);
      if (!job) {
        stop();
        mesh?.root.removeFromParent();
        mesh?.dispose();
        [part, cfg, field, mesh, plan, timed, strokes, fieldKey] = [null, null, null, null, null, null, [], ""];
        clear(strokeGroup);
        clear(travelGroup);
        return;
      }
      const isNewPart = !part || part.kind !== job.part.kind || part.mount !== job.part.mount;
      part = job.part;
      cfg = job.gun;
      strokes = job.strokes;
      partFrame.matrix.copy(partMatrix(part));
      partFrame.matrixWorldNeedsUpdate = true;
      const { color, ...physical } = cfg;
      const used = usedFaces(strokes);
      const faces: Face[] = used.length ? used : [MAIN];
      const key = JSON.stringify([part, physical, faces]);
      if (key !== fieldKey) {
        fieldKey = key;
        mesh?.root.removeFromParent();
        mesh?.dispose();
        field = new PaintField(part, cfg, faces);
        mesh = createPartMesh(part.kind, field);
        partFrame.add(mesh.root);
        if (isNewPart) appear = 0;
      }
      mesh!.setGlueColor(color);
      gun.setGlue(color, cfg.standoff / 1000, cfg.fan);
      plan = saved ?? (strokes.some((s) => s.length > 1) ? buildPlan(part, cfg, strokes) : null);
      timed = plan ? timePlan(plan) : null;
      ready = readyJoints();
      stop();
      resetFilm();
      redraw();
      drawTravel();
    },

    preview: (s?: Stroke) => redraw(s),
    /** For lines in the air, which are seen against the room. */
    setInk(c: THREE.Color) {
      ink.copy(c);
      drawTravel();
    },
    /** Seconds of the whole job; 0 without one. */
    get duration() {
      return timed?.duration ?? 0;
    },

    /** Point of the part under the cursor, in stroke units. */
    pick(ray: THREE.Raycaster): StrokePoint | null {
      if (!mesh || !part) return null;
      const hit = ray.intersectObjects(mesh.surface, false)[0];
      if (!hit) return null;
      const p = partFrame.worldToLocal(hit.point.clone());
      const S = part.size / 1000;
      const r = (x: number) => Math.round((x / S) * 1e4) / 1e4;
      const n = hit.face!.normal;
      if (n.z < 0.75) {
        // Which side is it? Round parts go by position, because the flanks of the teeth look sideways
        const kind = part.kind, job = part;
        const [dx, dy] = isRound(kind) ? [p.x, p.y] : [n.x, n.y];
        const f = SIDES.reduce((best, g) => {
          const score = (g2: Face) => dx * sideNormal2(job, g2)[0] + dy * sideNormal2(job, g2)[1];
          return score(g) > score(best) ? g : best;
        });
        const out = sideNormal2(part, f), a = alongAxis(f);
        const along = r(p.x * a[0] + p.y * a[1]);
        const seen = sideDepth(kind, along, r(p.z), out);
        const half = sideHalf(kind, out);
        const outwards = isRound(kind) ? Math.hypot(p.x, p.y) > 0.4 * S : n.x * out[0] + n.y * out[1] > 0.3;
        if (outwards && seen !== null && Math.abs(seen - r(p.x * out[0] + p.y * out[1])) < 0.05) {
          return [Math.max(-half, Math.min(half, along)), r(p.z), f];
        }
      }
      return n.z > -0.1 && partHeight(part.kind, r(p.x), r(p.y)) !== null ? [r(p.x), r(p.y)] : null;
    },
    /** Index of the stroke near a picked point, or -1. */
    strokeAt(p: StrokePoint, within = 0.03): number {
      const [u, v] = p;
      let best = -1, bestD = within;
      strokes.forEach((s, i) => {
        for (let k = 0; k < s.length; k++) {
          if (faceOf(s[k]) !== faceOf(p)) continue;
          const before = s[Math.max(0, k - 1)];
          const [ax, ay] = faceOf(before) === faceOf(p) ? before : (surfaceCrossing(part!, before, s[k]).at(-1) ?? s[k]), [bx, by] = s[k];
          const L2 = (bx - ax) ** 2 + (by - ay) ** 2;
          const t = L2 ? Math.max(0, Math.min(1, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / L2)) : 0;
          const dist = Math.hypot(u - ax - t * (bx - ax), v - ay - t * (by - ay));
          if (dist < bestD) [bestD, best] = [dist, i];
        }
      });
      return best;
    },

    play() {
      if (!timed) return;
      if (state === "paused") state = "playing";
      else if (state === "idle" || state === "done") {
        resetFilm();
        time = 0;
        state = "approach";
      }
    },
    pause() {
      if (state === "playing") state = "paused";
    },
    reset() {
      stop();
      resetFilm();
    },
    /** Shows the job as it is after `t` seconds, with the glue that is on the part by then. */
    seek(t: number) {
      if (!timed || !field) return;
      const to = Math.max(0, Math.min(timed.duration, t));
      if (to < time || state === "idle") {
        resetFilm();
        time = 0;
      }
      sprayAlong(field, timed, time, to, 0.1);
      time = to;
      mesh?.refresh();
      state = to >= timed.duration ? "done" : "paused";
      jump = true;
    },
    setSpeed: (s: number) => void (speed = s),

    /**
     * Advance one frame. Returns the joints the arm should show and whether to follow them rigidly,
     * or null when the caller decides (live robot, or no part).
     */
    update(dt: number, joints: number[], live: { gun?: LiveGun } | null): { q: number[]; rigid: boolean } | null {
      if (!part || !field || !mesh) {
        moving = gun.update(dt, false);
        return null;
      }
      if (appear < 1) {
        // The part settles onto the fixture
        appear = Math.min(1, appear + dt / 0.6);
        const e = 1 - (1 - appear) ** 3;
        mesh.root.scale.setScalar(0.85 + 0.15 * e);
        mesh.root.position.z = 0.09 * (1 - e);
      }

      let result: { q: number[]; rigid: boolean } | null = null;
      spraying = false;
      if (state === "playing" && timed) {
        const next = Math.min(timed.duration, time + dt * speed);
        sprayAlong(field, timed, time, next);
        time = next;
        const s = timed.at(time);
        spraying = s.spraying;
        const q = solveIK(mat.compose(s.position, s.quaternion, scl), joints);
        if (q) result = { q, rigid: true };
        mesh.refresh();
        if (time >= timed.duration) state = "done";
      } else if (state === "paused" || state === "done") {
        if (jump && timed) {
          const s = timed.at(time);
          result = { q: solveIK(mat.compose(s.position, s.quaternion, scl), HOME_JOINTS) ?? joints, rigid: true };
        } else result = { q: joints, rigid: true };
        jump = false;
      } else if (state === "approach" && timed) {
        const s = timed.at(0);
        const q = solveIK(mat.compose(s.position, s.quaternion, scl), HOME_JOINTS); // same arm shape as the checked path
        if (!q) state = "idle";
        else {
          result = { q, rigid: false };
          if (q.every((v, i) => Math.abs(v - joints[i]) < 0.004)) state = "playing";
        }
      } else if (live) {
        // Real run: spray from where the robot's nozzle actually is
        const g = live.gun;
        if (g && g.run && g.run !== liveRun) {
          liveRun = g.run;
          resetFilm();
          // The page was opened in the middle of a job: what was sprayed before is worked out from the plan
          if (plan && timed && g.point && g.point > 2) {
            sprayAlong(field, timed, 0, arrivalTimes(plan.waypoints)[Math.min(g.point, plan.waypoints.length) - 2], 0.1);
            mesh.refresh();
          }
        }
        spraying = !!g?.on;
        model.tool.updateWorldMatrix(true, false);
        inv.copy(model.baseFrame.matrixWorld).invert().multiply(model.tool.matrixWorld).decompose(pos, quat, scl);
        scl.set(1, 1, 1);
        axis.set(0, 0, 1).applyQuaternion(quat);
        pos.addScaledVector(axis, GUN_LENGTH);
        if (spraying) {
          const from = hasLastLive ? lastLive.clone() : pos.clone();
          const n = Math.max(1, Math.min(20, Math.ceil(from.distanceTo(pos) / 0.004)));
          for (let i = 1; i <= n; i++) field.spray(new THREE.Vector3().lerpVectors(from, pos, i / n), axis, dt / n);
          mesh.refresh();
        }
        lastLive.copy(pos);
        hasLastLive = true;
      } else {
        if (ready) result = { q: ready, rigid: false };
      }
      gun.setLevel(1 - (field.stats().usedMl % RESERVOIR_ML) / RESERVOIR_ML);
      moving = gun.update(dt, spraying) || spraying || appear < 1 || state === "playing" || state === "approach";
      // Drawn lines fade while painting so the wet film is visible
      const showLines = state === "idle" && !(live && liveRun && field.stats().usedMl > 0);
      strokeGroup.visible = travelGroup.visible = showLines;
      return result;
    },

    /** Whether the last frame looks different from the one before because of the paint job. */
    changed(): boolean {
      const result = moving || wasMoving; // one frame more, for the last change
      wasMoving = moving;
      return result;
    },

    hud(): PaintHud | null {
      if (!field) return null;
      return { ...field.stats(), state, spraying, progress: timed ? time / timed.duration : 0 };
    },

    dispose() {
      gun.dispose();
      mesh?.dispose();
      clear(strokeGroup);
      clear(travelGroup);
    },
  };
}
export type PaintScene = ReturnType<typeof createPaintScene>;
