import * as THREE from "three";
import type { PaintScene } from "@/components/robot/paintScene";
import type { PaintTool } from "@/components/trajectory/PaintOverlay";
import { faceOf, simplify, type Stroke, type StrokePoint } from "@/lib/paint/plan";
import type { Waypoint } from "@/lib/trajectory/patterns";
import type { Engine } from "./engine";

export type Vec = { x: number; y: number; z: number };

/** What can be changed with the pointer right now. Read at every event, so it is always the latest. */
export interface Editable {
  points: Waypoint[];
  draft: Vec | null;
  selected: number | null;
  /** Drag up and down instead of across the table. */
  heightMode: boolean;
  snapMm: number;
  onPoints?: (points: Waypoint[]) => void;
  onDraft?: (p: Vec) => void;
  onSelect: (index: number | null) => void;
  onInsert: (at: Vec, after: number | null) => void;
  /** Before the first change of a drag, for Undo. */
  onGrab: () => void;
  onLabel: (label: { p: Vec; x: number; y: number } | null) => void;
  /** Painting: lines on the part. */
  strokes: Stroke[] | null;
  tool: PaintTool;
  onStrokes?: (strokes: Stroke[]) => void;
}

const PICK_RADIUS = 18; // px
const NEW_POINT_HEIGHT = 0.2;

/** Everything the pointer does on the stage besides turning the view: moving points, and drawing on the part. */
export function connectPointer(engine: Engine, paint: PaintScene, read: () => Editable) {
  const { canvas, camera, controls, model } = engine;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3();
  const up = () => new THREE.Vector3(0, 0, 1).transformDirection(model.baseFrame.matrixWorld);
  const toWorld = (p: Vec) => model.baseFrame.localToWorld(new THREE.Vector3(p.x, p.y, p.z));
  const aim = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };

  // --- Points ---
  type Target = { kind: "point" | "draft"; index: number };
  let drag: (Target & { vertical: boolean; offset: THREE.Vector3; working: Waypoint[]; start: Vec }) | null = null;
  let downAt: { x: number; y: number } | null = null;
  /** The first click of a double-click clears the selection; the new point still goes after it. */
  let cleared: { index: number; at: number } | null = null;

  const pick = (e: MouseEvent): Target | null => {
    const r = canvas.getBoundingClientRect();
    const E = read();
    const candidates: (Target & { p: Vec })[] = E.onPoints ? E.points.map((p, index) => ({ kind: "point", index, p })) : [];
    if (E.onDraft && E.draft) candidates.push({ kind: "draft", index: -1, p: E.draft });
    let best: Target | null = null, nearest = PICK_RADIUS;
    for (const c of candidates) {
      const v = toWorld(c.p).project(camera);
      if (v.z > 1) continue; // behind the camera
      const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY);
      if (d < nearest) [nearest, best] = [d, c];
    }
    return best;
  };
  const snap = (v: number) => {
    const s = read().snapMm / 1000;
    return Math.round(Math.round(v / s) * s * 1e4) / 1e4;
  };
  const label = (e: MouseEvent, p: Vec) => {
    const r = canvas.getBoundingClientRect();
    read().onLabel({ p, x: e.clientX - r.left, y: e.clientY - r.top });
  };

  // --- Lines on the part ---
  let line: Stroke | null = null;
  let lineStart: StrokePoint | null = null;
  /** "Points" tool: the next click goes on with the last line. */
  let open = false;
  const hold = (e: PointerEvent) => {
    (document.activeElement as HTMLElement | null)?.blur(); // so that Enter ends the line instead of pressing a button
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const paintDown = (e: PointerEvent): boolean => {
    const { strokes, tool, onStrokes } = read();
    if (!strokes || !onStrokes || tool === "view" || e.button !== 0) return false;
    aim(e);
    const at = paint.pick(ray);
    if (!at) return false; // beside the part: turn the view
    if (paint.simulating) paint.reset();
    hold(e);
    if (tool === "draw") {
      line = [at];
      lineStart = at;
      paint.preview(line);
    } else if (tool === "points") {
      const going = open && strokes.length > 0;
      onStrokes(going ? [...strokes.slice(0, -1), [...strokes[strokes.length - 1], at]] : [...strokes, [at]]);
      open = true;
    } else {
      const i = paint.strokeAt(at);
      if (i >= 0) onStrokes(strokes.filter((_, k) => k !== i));
    }
    engine.invalidate();
    return true;
  };
  const paintMove = (e: PointerEvent): boolean => {
    const { strokes, tool, onStrokes } = read();
    if (!strokes || !onStrokes) return false;
    if (tool === "view" || (e.buttons && !line)) return true;
    aim(e);
    const at = paint.pick(ray);
    canvas.style.cursor = at || line ? "crosshair" : "grab";
    if (!line || !at) return true;
    if (e.shiftKey) line = [lineStart!, at];
    else {
      const last = line[line.length - 1];
      if (faceOf(at) === faceOf(last) && Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.012) return true;
      line.push(at);
    }
    paint.preview(line);
    engine.invalidate();
    return true;
  };
  const paintUp = (e: PointerEvent) => {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    controls.enabled = true;
    if (!line) return;
    const done = simplify(line, 0.006);
    line = null;
    const { strokes, onStrokes } = read();
    if (e.type === "pointerup" && strokes && done.length > 1) onStrokes?.([...strokes, done]);
    else paint.preview();
    engine.invalidate();
  };

  // --- Events ---
  const down = (e: PointerEvent) => {
    if (paintDown(e)) return;
    const E = read();
    if ((!E.onPoints && !E.onDraft) || e.button !== 0) return;
    downAt = { x: e.clientX, y: e.clientY };
    const target = pick(e);
    if (!target) return;
    const from = target.kind === "draft" ? E.draft! : E.points[target.index];
    const at = toWorld(from);
    const vertical = e.shiftKey || E.heightMode;
    if (vertical) {
      const n = camera.getWorldDirection(new THREE.Vector3());
      n.addScaledVector(up(), -n.dot(up()));
      if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
      plane.setFromNormalAndCoplanarPoint(n.normalize(), at);
    } else plane.setFromNormalAndCoplanarPoint(up(), at);
    aim(e);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    if (target.kind === "point") {
      E.onGrab();
      E.onSelect(target.index);
    }
    drag = { ...target, vertical, offset: at.sub(hit), working: E.points.map((p) => ({ ...p })), start: { x: from.x, y: from.y, z: from.z } };
    controls.enabled = false;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
    label(e, drag.start);
    e.preventDefault();
  };
  const move = (e: PointerEvent) => {
    if (paintMove(e)) return;
    const E = read();
    if (!E.onPoints && !E.onDraft) return;
    if (!drag) {
      if (!e.buttons) canvas.style.cursor = pick(e) ? "pointer" : "grab";
      return;
    }
    aim(e);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    const at = model.baseFrame.worldToLocal(hit.add(drag.offset));
    const s = drag.start;
    const p: Vec = drag.vertical ? { x: s.x, y: s.y, z: Math.max(0, snap(at.z)) } : { x: snap(at.x), y: snap(at.y), z: s.z };
    if (drag.kind === "draft") E.onDraft?.(p);
    else {
      drag.working[drag.index] = { ...drag.working[drag.index], ...p };
      E.onPoints?.([...drag.working]);
    }
    label(e, p);
  };
  const end = (e: PointerEvent) => {
    const E = read();
    if (E.strokes) return paintUp(e);
    const dragged = !!drag;
    if (drag) {
      drag = null;
      controls.enabled = true;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      canvas.style.cursor = "grab";
      E.onLabel(null);
    }
    // A click beside the points, as opposed to turning the view, clears the selection
    if (!dragged && downAt && E.onPoints && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4 && !pick(e)) {
      if (E.selected !== null) cleared = { index: E.selected, at: performance.now() };
      E.onSelect(null);
    }
    downAt = null;
  };
  const twice = (e: MouseEvent) => {
    const E = read();
    if (!E.onPoints || pick(e)) return;
    const after = E.selected ?? (cleared && performance.now() - cleared.at < 600 && cleared.index < E.points.length ? cleared.index : null);
    cleared = null;
    const z = (after !== null ? E.points[after] : E.points[E.points.length - 1])?.z ?? NEW_POINT_HEIGHT;
    plane.setFromNormalAndCoplanarPoint(up(), toWorld({ x: 0, y: 0, z }));
    aim(e);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    const at = model.baseFrame.worldToLocal(hit);
    E.onInsert({ x: snap(at.x), y: snap(at.y), z }, after);
  };

  canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("dblclick", twice);
  return {
    /** The next click with the "Points" tool starts a new line. */
    endLine: () => void (open = false),
    dispose() {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("dblclick", twice);
    },
  };
}
