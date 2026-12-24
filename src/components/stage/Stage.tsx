"use client";
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref, type RefObject } from "react";
import * as THREE from "three";
import { createPaintScene, type LiveGun, type PaintScene } from "@/components/robot/paintScene";
import { DEFAULT_JOINTS } from "@/components/robot/ur10eModel";
import type { RobotPose } from "@/hooks/useCobotSocket";
import type { PaintStats } from "@/lib/paint/deposit";
import { HOME_JOINTS } from "@/lib/paint/clearance";
import { linkFrames } from "@/lib/paint/ik";
import { facesRobot, partTop, type PartConfig } from "@/lib/paint/parts";
import { paintZone, partMatrix, usedFaces, type GunConfig, type Stroke } from "@/lib/paint/plan";
import { reachZone, rotationOf } from "@/lib/paint/reach";
import { TOOL_DOWN, type Waypoint } from "@/lib/trajectory/patterns";
import { SAFE_LIMITS } from "@/lib/trajectory/safety";
import { createEngine, NO_INSETS, type Engine, type Insets } from "./engine";
import { createPlayer, type SimState } from "./motion";
import { createDraft, createPath, createTrail } from "./path";
import { connectPointer, type Editable, type Vec } from "./pointer";
import { createReachZone } from "./reachZone";
import { createFloorGrid, type RoomColors } from "./studio";

export type View = "wide" | "front" | "side" | "top" | "close";
export interface StageJob {
  part: PartConfig;
  gun: GunConfig;
  strokes: Stroke[];
  /** Saved jobs: gun on or off per point of `points`. */
  spray?: boolean[];
}
/** What is happening on the stage; about ten times per second while something does. */
export interface StageHud {
  state: SimState;
  /** Seconds. */
  time: number;
  duration: number;
  spraying: boolean;
  /** Null for paths without glue. */
  paint: PaintStats | null;
}
export interface StageHandle {
  play(): void;
  pause(): void;
  reset(): void;
  seek(seconds: number): void;
  setSpeed(speed: number): void;
  endLine(): void;
}

interface StageProps {
  ref?: Ref<StageHandle>;
  /** Path of the flange in the robot's base frame, metres. */
  points: Waypoint[];
  paint?: StageJob | null;
  livePoseRef?: RefObject<RobotPose | null>;
  /**
   * robot: shows the arm as it really stands, and no arm at all while nobody knows that.
   * job: the arm belongs to the picture; it waits at the job and can play it.
   */
  follow: "robot" | "job";
  /** Changes whenever the colours of the room around the stage change. */
  room: string;
  /** What the page covers. */
  insets?: Insets;
  view?: View;
  /** Another value asks for the same view again. */
  shot?: number;
  reach?: boolean;
  grid?: boolean;
  /** Real job: the point the arm is moving to, from 1. */
  progress?: number | null;
  /** The ring on the floor, 0 to 1; null = none. */
  ring?: number | null;
  invalid?: Set<number>;
  selected?: number | null;
  draft?: Vec | null;
  draftInvalid?: boolean;
  /** Makes the stage editable. */
  edit?: () => Editable;
  onHud?: (hud: StageHud) => void;
  className?: string;
}

/** Older than this, a pose says nothing about where the arm is (ms). */
const LIVE_TIMEOUT = 1500;
const SMOOTHING = 14;
const NONE: Waypoint[] = [];

/** Points of the base frame in the room, where Y is up. */
const inRoom = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.z, -p.y);

/** The joints and the elbow of the arm, in the room. */
const armPoints = (q: number[]) => linkFrames(q).map((m) => inRoom(new THREE.Vector3().setFromMatrixPosition(m)));

/** Where the camera stands for each view. The arm works away from its base, so that direction decides what front is. */
function cameraSide(view: View, work: THREE.Vector3, part?: PartConfig | null): THREE.Vector3 {
  const out = new THREE.Vector3(work.x, 0, work.z);
  if (out.lengthSq() < 1e-4) out.set(0, 0, 1);
  out.normalize();
  const turned = (degrees: number, height: number) => out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (degrees * Math.PI) / 180).setY(height);
  switch (view) {
    case "front": return turned(0, 0.16);
    case "side": return turned(90, 0.1);
    case "top": return turned(0, 0).multiplyScalar(0.02).setY(1);
    // A standing part that looks at the robot is seen from the robot's side, past the arm
    default: return part?.mount === "upright" && facesRobot(part) ? turned(98, view === "close" ? 0.3 : 0.34) : turned(52, view === "close" ? 0.6 : 0.4);
  }
}

/** The 3D picture. It has no background and no buttons: both belong to the page. */
export default function Stage({
  ref, points, paint, livePoseRef, follow, room, insets = NO_INSETS, view = "wide", shot = 0, reach = false, grid = false, progress = null, ring = null,
  invalid, selected = null, draft, draftInvalid = false, edit, onHud, className,
}: StageProps) {
  const mount = useRef<HTMLDivElement>(null);
  const parts = useRef<{
    engine: Engine;
    paint: PaintScene;
    path: ReturnType<typeof createPath>;
    draft: ReturnType<typeof createDraft>;
    zone: ReturnType<typeof createReachZone>;
    grid: ReturnType<typeof createFloorGrid>;
    trail: ReturnType<typeof createTrail>;
    player: ReturnType<typeof createPlayer>;
    joints: number[];
    colors: RoomColors;
    endLine: () => void;
  } | null>(null);
  const latest = useRef({ follow, paint, edit, onHud, livePoseRef, progress });
  useEffect(() => {
    latest.current = { follow, paint, edit, onHud, livePoseRef, progress };
  });
  const editable = !!edit;
  /** Points the camera at the job and the arm; the travel takes this many seconds. */
  const aim = useRef<(seconds: number) => void>(() => undefined);

  // --- The room, once ---
  useEffect(() => {
    const engine = createEngine(mount.current!);
    const { model } = engine;
    const paintScene = createPaintScene(model);
    const path = createPath(model.baseFrame), draftPoint = createDraft(model.baseFrame), zone = createReachZone(model.baseFrame);
    const floorGrid = createFloorGrid(), trail = createTrail(engine.scene), player = createPlayer();
    model.baseFrame.add(floorGrid.group);
    const pointer = connectPointer(engine, paintScene, () => latest.current.edit?.() ?? { ...IDLE });

    const joints = [...(latest.current.follow === "job" ? HOME_JOINTS : DEFAULT_JOINTS)];
    parts.current = { engine, paint: paintScene, path, draft: draftPoint, zone, grid: floorGrid, trail, player, joints, colors: engine.paintRoom(), endLine: pointer.endLine };
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __STAGE: parts.current });

    let wasLive: boolean | null = null, lastLook = 0;
    let lastHud = 0, hudKey = "", simPoint = 0;
    const tip = new THREE.Vector3();
    engine.frames.add((dt) => {
      const { follow, paint, livePoseRef, onHud, progress } = latest.current;
      const pose = livePoseRef?.current;
      const live = !!pose && Date.now() - (pose.receivedAt ?? 0) < LIVE_TIMEOUT && pose.q?.length === 6;
      let changed = false;
      if (live !== wasLive) {
        // An arm that nobody knows anything about is not drawn; one that comes back is there at once
        if (live && follow === "robot") {
          pose!.q.forEach((v, i) => (joints[i] = v));
          aim.current(0);
        }
        model.setVisible(follow === "job" || live);
        trail.reset();
        wasLive = live;
        changed = true;
      }

      const real: { gun?: LiveGun } | null = follow === "robot" ? { gun: live && pose!.gun ? { ...pose!.gun, point: progress ?? undefined } : undefined } : null;
      const wanted = paintScene.update(dt, joints, real) ?? player.update(dt, joints) ?? (live ? { q: pose!.q, rigid: false } : follow === "job" && player.motion ? { q: player.motion.start, rigid: false } : null);
      if (wanted) {
        const k = wanted.rigid ? 1 : 1 - Math.exp(-(live && !paintScene.simulating && player.state === "idle" ? SMOOTHING : 5) * dt);
        for (let i = 0; i < 6; i++) {
          const step = (wanted.q[i] - joints[i]) * k;
          if (Math.abs(step) > 1e-6) {
            joints[i] += step;
            changed = true;
          }
        }
      }
      if (changed) {
        model.setJoints(joints);
        if (live && follow === "robot") {
          model.tool.getWorldPosition(tip);
          trail.add(tip);
        }
      }
      if (paintScene.changed()) changed = true;
      if (!paint && follow === "job" && player.point !== simPoint) {
        simPoint = player.point;
        path.setProgress(simPoint || progress);
        changed = true;
      }

      // An arm that leaves the picture takes the camera along
      if (changed && live && performance.now() - lastLook > 400) {
        lastLook = performance.now();
        if (!armPoints(joints).every((p) => engine.sees(p))) aim.current(1.2);
      }

      if (onHud && performance.now() - lastHud > 90) {
        lastHud = performance.now();
        const h = paintScene.hud();
        const hud: StageHud = h
          ? { state: h.state, time: h.progress * paintScene.duration, duration: paintScene.duration, spraying: h.spraying, paint: h }
          : { state: player.state, time: player.time, duration: player.duration, spraying: false, paint: null };
        const key = JSON.stringify(hud);
        if (key !== hudKey) {
          hudKey = key;
          onHud(hud);
        }
      }
      return changed;
    });

    return () => {
      pointer.dispose();
      paintScene.dispose();
      path.dispose();
      draftPoint.dispose();
      zone.dispose();
      floorGrid.dispose();
      trail.dispose();
      engine.dispose();
      parts.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => {
    const active = () => (latest.current.paint ? parts.current?.paint : parts.current?.player);
    return {
      play: () => active()?.play(),
      pause: () => active()?.pause(),
      reset: () => active()?.reset(),
      seek: (t) => active()?.seek(t),
      setSpeed: (s) => {
        parts.current?.paint.setSpeed(s);
        parts.current?.player.setSpeed(s);
      },
      endLine: () => parts.current?.endLine(),
    };
  }, []);

  // --- Colours ---
  const drawn = useRef<() => void>(() => undefined);
  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    p.colors = p.engine.paintRoom();
    p.paint.setInk(p.colors.ink);
    p.trail.setInk(p.colors.ink);
    p.grid.setInk(p.colors.ink);
    drawn.current();
  }, [room]);

  // --- The job ---
  const spray = paint?.spray?.length === points.length ? paint.spray : undefined;
  const jobKey = JSON.stringify(paint ? [paint, spray ? points : null] : null);
  useEffect(() => {
    const { paint } = latest.current;
    parts.current?.paint.setJob(paint ?? null, spray ? { waypoints: points, spray } : null);
    parts.current?.engine.invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobKey]);

  const plain = paint ? NONE : points; // a paint job draws its own path
  const pointsKey = JSON.stringify(plain);
  useEffect(() => {
    parts.current?.player.set(JSON.parse(pointsKey));
    parts.current?.trail.reset();
  }, [pointsKey]);
  const lookKey = JSON.stringify([[...(invalid ?? [])], selected]);
  useEffect(() => {
    drawn.current = () => {
      const p = parts.current;
      if (!p) return;
      const { paint, progress } = latest.current;
      p.path.draw(paint ? NONE : JSON.parse(pointsKey), p.colors, { invalid, selected, progress });
      p.engine.invalidate();
    };
    drawn.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, lookKey, progress === null]);
  useEffect(() => {
    parts.current?.path.setProgress(progress);
    parts.current?.engine.invalidate();
  }, [progress]);
  useEffect(() => parts.current?.engine.ring.set(ring), [ring]);

  const last = points[points.length - 1];
  const draftKey = JSON.stringify([draft ?? null, last ? [last.x, last.y, last.z] : null, draftInvalid]);
  useEffect(() => {
    parts.current?.draft.draw(draft, last ?? null, draftInvalid);
    parts.current?.engine.invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // --- Reach: for the sides that are painted, or for the way the tool points at the path ---
  const first = points[0];
  const reachKey = reach
    ? JSON.stringify(
        paint
          ? { part: { ...paint.part, size: 0, z: 0 }, gun: { ...paint.gun, color: "" }, faces: usedFaces(paint.strokes) }
          : { roll: first?.roll ?? TOOL_DOWN.rx, pitch: first?.pitch ?? TOOL_DOWN.ry, yaw: first?.yaw ?? TOOL_DOWN.rz, turn: Math.atan2(first?.y ?? -1, first?.x ?? 0) }
      )
    : "";
  const rings = useMemo(() => {
    if (!reachKey) return [];
    const k = JSON.parse(reachKey);
    if (k.part) return paintZone(k.part, k.gun, k.faces);
    const aim = new THREE.Vector3(0, 0, 1).applyQuaternion(rotationOf(k)).applyAxisAngle(new THREE.Vector3(0, 0, 1), -k.turn);
    return reachZone({ aims: [[aim]], length: 0, minZ: SAFE_LIMITS.minZ, maxZ: SAFE_LIMITS.maxZ });
  }, [reachKey]);
  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    p.zone.draw(rings, p.colors);
    p.engine.invalidate();
  }, [rings, room]);
  useEffect(() => {
    if (!parts.current) return;
    parts.current.grid.group.visible = grid;
    parts.current.engine.invalidate();
  }, [grid]);

  // --- Camera ---
  const { top, right, bottom, left } = insets;
  useEffect(() => parts.current?.engine.setInsets({ top, right, bottom, left }), [top, right, bottom, left]);
  // While somebody draws, the view stays where it is; another part or place is worth a new one
  const sceneKey = paint ? JSON.stringify(paint.part) : editable ? "" : pointsKey;
  const look = (seconds: number) => {
    const p = parts.current;
    if (!p) return;
    const { paint } = latest.current;
    const box = new THREE.Box3();
    const work = new THREE.Vector3(0, 0, 0);
    if (paint) {
      const S = paint.part.size / 1000, M = partMatrix(paint.part);
      for (const x of [-0.55, 0.55]) for (const y of [-0.55, 0.55]) for (const z of [0, partTop(paint.part.kind)]) {
        box.expandByPoint(inRoom(new THREE.Vector3(x * S, y * S, z * S).applyMatrix4(M)));
      }
      work.copy(inRoom(paint.part));
    } else if (points.length) {
      points.forEach((q) => box.expandByPoint(inRoom(q)));
      box.getCenter(work);
    }
    const from = cameraSide(view, work, paint?.part);
    if (view === "close" && !box.isEmpty()) {
      return p.engine.show(box.expandByScalar(paint ? 0.07 : 0.09), from, seconds);
    }
    // The base, and the arm where it is now and where the job takes it
    const poses = [p.joints, ...(paint ? [HOME_JOINTS] : p.player.motion?.poses ?? [])];
    for (const q of poses) for (const at of armPoints(q)) box.expandByPoint(at.clone().addScalar(0.08)).expandByPoint(at.addScalar(-0.08));
    box.expandByPoint(new THREE.Vector3(-0.2, 0, -0.2)).expandByPoint(new THREE.Vector3(0.2, 0, 0.2));
    p.engine.show(box, from, seconds);
  };
  useEffect(() => {
    aim.current = look;
  });
  useEffect(() => {
    look(1.1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, shot, sceneKey, editable]);

  return <div ref={mount} className={className} />;
}

const IDLE: Editable = {
  points: NONE,
  draft: null,
  selected: null,
  heightMode: false,
  snapMm: 5,
  onSelect: () => undefined,
  onInsert: () => undefined,
  onGrab: () => undefined,
  onLabel: () => undefined,
  strokes: null,
  tool: "view",
};
