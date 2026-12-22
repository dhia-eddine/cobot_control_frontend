"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ArrowDownUp, ChevronLeft, CircleDashed, ChevronRight, Maximize2, Minimize2, Move, Plus, Trash2, Undo2 } from "lucide-react";
import { createUR10eModel, DEFAULT_JOINTS, RobotModel } from "./robot/ur10eModel";
import { createPaintScene, type PaintHud, type PaintScene } from "./robot/paintScene";
import { PaintPlayer, PaintReadout, PaintToolbar, type PaintTool } from "./trajectory/PaintOverlay";
import type { RobotPose } from "@/hooks/useCobotSocket";
import type { PartConfig } from "@/lib/paint/parts";
import { faceOf, paintZone, simplify, usedFaces, type GunConfig, type Stroke, type StrokePoint } from "@/lib/paint/plan";
import NumberField from "./trajectory/NumberField";
import { TOOL_DOWN } from "@/lib/trajectory/patterns";
import { reachZone, rotationOf, type ReachRing } from "@/lib/paint/reach";
import { SAFE_LIMITS } from "@/lib/trajectory/safety";

interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

interface Trajectory3DViewerProps {
  /** Waypoints in the UR base frame (meters), as stored in the backend. */
  points: TrajectoryPoint[];
  /** Live joint stream from the robot bridge; when absent or stale the robot shows its idle pose. */
  livePoseRef?: React.RefObject<RobotPose | null>;
  className?: string;
  style?: React.CSSProperties;
  /** Kept for backwards compatibility; waypoint size is now in real units. */
  pointSize?: number;
  /** A point being edited before it is added (base frame, metres): drawn as a ghost marker. */
  draftPoint?: { x: number; y: number; z: number } | null;
  /** Draws the draft marker in red when it fails the safety checks. */
  draftInvalid?: boolean;
  /** When given, points can be edited with the mouse in fullscreen (drag, add, delete). */
  onPointsChange?: (points: TrajectoryPoint[]) => void;
  /** When given, the draft marker can be dragged in fullscreen. */
  onDraftChange?: (p: { x: number; y: number; z: number }) => void;
  /** Waypoints that fail the safety checks (drawn red). */
  invalidIndexes?: Set<number>;
  /** Extra status shown at the bottom in fullscreen (e.g. safety summary). */
  footer?: React.ReactNode;
  /** Paint mode: shows the part and the spray gun, and lets the user simulate the job. */
  paint?: { part: PartConfig; gun: GunConfig; strokes: Stroke[]; /** Saved jobs: gun on/off per point of `points`. */ spray?: boolean[] } | null;
  /** When given, spray lines can be drawn on the part. */
  onStrokesChange?: (strokes: Stroke[]) => void;
}

type Vec = { x: number; y: number; z: number };
type DragState = {
  kind: "point" | "draft";
  index: number;
  vertical: boolean;
  offset: THREE.Vector3; // world-space offset between the grab point and the point centre
  working: TrajectoryPoint[];
  start: Vec;
};

/** Dev-only debug handle: window.__COBOT_TWIN */
type TwinWindow = Window & { __COBOT_TWIN?: { model: RobotModel; camera: THREE.PerspectiveCamera; paint: PaintScene } };

const LIVE_TIMEOUT_MS = 1500; // pose older than this => "offline"
const TRAIL_MAX = 800; // TCP trail samples
const TRAIL_MIN_STEP = 0.002; // m between trail samples
const SMOOTHING = 14; // higher = snappier joint following
const PICK_RADIUS_PX = 16; // how close the cursor must be to grab a point
const UNDO_LIMIT = 50;
const DEFAULT_NEW_POINT: Vec = { x: -0.2, y: -0.5, z: 0.2 };

const Trajectory3DViewer: React.FC<Trajectory3DViewerProps> = ({
  points,
  livePoseRef,
  className,
  style,
  draftPoint,
  draftInvalid,
  onPointsChange,
  onDraftChange,
  invalidIndexes,
  footer,
  paint,
  onStrokesChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<RobotModel | null>(null);
  const pathGroupRef = useRef<THREE.Group | null>(null);
  const draftGroupRef = useRef<THREE.Group | null>(null);
  const reachGroupRef = useRef<THREE.Group | null>(null);
  const [showReach, setShowReach] = useState(true);
  const trailRef = useRef<{ line: THREE.Line; positions: Float32Array; count: number } | null>(null);
  const [live, setLive] = useState(false);

  // --- Fullscreen (native API, with a CSS overlay fallback where it is blocked) ---
  const [nativeFs, setNativeFs] = useState(false);
  const [overlayFs, setOverlayFs] = useState(false);
  const fullscreen = nativeFs || overlayFs;
  useEffect(() => {
    const onChange = () => {
      const on = document.fullscreenElement === containerRef.current;
      setNativeFs(on);
      if (on) setOverlayFs(false); // native won after the fallback kicked in
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (overlayFs) return setOverlayFs(false);
    const el = containerRef.current;
    if (!el?.requestFullscreen) return setOverlayFs(true);
    el.requestFullscreen().catch(() => setOverlayFs(true));
    // Some embedded browsers leave the request pending forever: fall back to a full-window overlay
    setTimeout(() => {
      if (!document.fullscreenElement) setOverlayFs(true);
    }, 700);
  };

  // Overlay fallback: stop the page behind it from scrolling
  useEffect(() => {
    if (!overlayFs) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [overlayFs]);

  // --- Mouse editing state ---
  const editing = fullscreen && !!(onPointsChange || onDraftChange);
  const [selected, setSelected] = useState<number | null>(null);
  const [heightMode, setHeightMode] = useState(false);
  const [snapMm, setSnapMm] = useState(5);
  const [dragLabel, setDragLabel] = useState<{ p: Vec; x: number; y: number } | null>(null);
  const undoRef = useRef<TrajectoryPoint[][]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const sel = selected !== null && selected < (points?.length ?? 0) ? selected : null;

  // --- Paint mode ---
  const paintRef = useRef<PaintScene | null>(null);
  const focusRef = useRef<((part: PartConfig) => void) | null>(null);
  const [tool, setTool] = useState<PaintTool>("draw");
  const [hud, setHud] = useState<PaintHud | null>(null);
  const [simSpeed, setSimSpeed] = useState(2);
  const [noGunSignal, setNoGunSignal] = useState(false); // bridge too old to report the spray gun
  const strokeUndo = useRef<Stroke[][]>([]);
  const [strokeUndoCount, setStrokeUndoCount] = useState(0);
  const lineOpen = useRef(false); // "Points" tool: the next click continues the last line
  const paintLatest = useRef({ paint, onStrokesChange, tool });
  useEffect(() => {
    paintLatest.current = { paint, onStrokesChange, tool };
  });
  const commitStrokes = useCallback((next: Stroke[]) => {
    strokeUndo.current.push(paintLatest.current.paint?.strokes ?? []);
    if (strokeUndo.current.length > UNDO_LIMIT) strokeUndo.current.shift();
    setStrokeUndoCount(strokeUndo.current.length);
    paintLatest.current.onStrokesChange?.(next);
  }, []);
  const undoStroke = useCallback(() => {
    const prev = strokeUndo.current.pop();
    setStrokeUndoCount(strokeUndo.current.length);
    lineOpen.current = false;
    if (prev) paintLatest.current.onStrokesChange?.(prev);
  }, []);
  const chooseTool = (t: PaintTool) => {
    lineOpen.current = false;
    setTool(t);
  };
  const painting = !!paint;
  const drawable = painting && !!onStrokesChange;
  useEffect(() => {
    if (!drawable) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.tagName === "INPUT" || t?.tagName === "TEXTAREA") return;
      if (e.key === "Enter" || e.key === "Escape") lineOpen.current = false;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoStroke();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawable, undoStroke]);

  // Latest values for the pointer handlers registered once in the scene effect
  const latest = useRef({ points, draftPoint, onPointsChange, onDraftChange, editing, heightMode, snapMm, sel });
  useEffect(() => {
    latest.current = { points, draftPoint, onPointsChange, onDraftChange, editing, heightMode, snapMm, sel };
  });

  const pushUndo = useCallback(() => {
    undoRef.current.push((latest.current.points ?? []).map((p) => ({ ...p })));
    if (undoRef.current.length > UNDO_LIMIT) undoRef.current.shift();
    setUndoCount(undoRef.current.length);
  }, []);
  const undo = useCallback(() => {
    const prev = undoRef.current.pop();
    setUndoCount(undoRef.current.length);
    if (prev) latest.current.onPointsChange?.(prev);
  }, []);
  const commitPoints = useCallback(
    (next: TrajectoryPoint[]) => {
      pushUndo();
      latest.current.onPointsChange?.(next);
    },
    [pushUndo]
  );
  const insertPoint = useCallback(
    (at: Vec, after: number | null) => {
      const pts = latest.current.points ?? [];
      const ref = after !== null ? pts[after] : pts[pts.length - 1];
      const ori = ref ? { roll: ref.roll, pitch: ref.pitch, yaw: ref.yaw } : { roll: TOOL_DOWN.rx, pitch: TOOL_DOWN.ry, yaw: TOOL_DOWN.rz };
      const idx = after !== null ? after + 1 : pts.length;
      const next = [...pts.slice(0, idx), { ...roundVec(at), ...ori }, ...pts.slice(idx)];
      commitPoints(next);
      setSelected(idx);
    },
    [commitPoints]
  );
  const deletePoint = useCallback(
    (i: number) => {
      const pts = latest.current.points ?? [];
      commitPoints(pts.filter((_, k) => k !== i));
      setSelected(pts.length > 1 ? Math.min(i, pts.length - 2) : null);
    },
    [commitPoints]
  );
  // Expose to the scene effect's handlers
  const actions = useRef({ insertPoint, deletePoint, undo, pushUndo, setSelected, setDragLabel });
  useEffect(() => {
    actions.current = { insertPoint, deletePoint, undo, pushUndo, setSelected, setDragLabel };
  }, [insertPoint, deletePoint, undo, pushUndo]);

  // Keyboard: Delete removes, Ctrl+Z undoes, Escape leaves the overlay fallback
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.tagName === "INPUT" || t?.tagName === "TEXTAREA") return;
      if (e.key === "Escape" && overlayFs) setOverlayFs(false);
      if (!editing) return;
      if ((e.key === "Delete" || e.key === "Backspace") && latest.current.sel !== null && onPointsChange) {
        e.preventDefault();
        deletePoint(latest.current.sel);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, overlayFs, editing, onPointsChange, deletePoint, undo]);

  // --- Scene setup (once) ---
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f6f9);
    scene.fog = new THREE.Fog(0xf4f6f9, 6, 14);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
    camera.position.set(1.65, 0.95, 1.0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(-0.1, 0.42, 0.28);
    controls.minDistance = 0.4;
    controls.maxDistance = 6;
    controls.maxPolarAngle = Math.PI / 2 - 0.02; // stay above the floor
    controls.update();

    // Studio reflections: without an environment the metal parts have nothing to reflect and look black
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.7;
    room.dispose();
    pmrem.dispose();

    // Lighting: soft sky fill + one shadow-casting key light
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c2cc, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(1.8, 3.2, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1.6;
    key.shadow.camera.right = 1.6;
    key.shadow.camera.top = 1.6;
    key.shadow.camera.bottom = -1.6;
    key.shadow.camera.near = 1; // tight depth range: bias is a fraction of it (default 500 m => 20 cm shadow gaps)
    key.shadow.camera.far = 8;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.006; // prevents shadow acne on flat caps
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xdbe8ff, 0.6);
    rim.position.set(-2, 1.5, -2);
    scene.add(rim);

    // Floor: shadow catcher + 10 cm grid (1 m major lines)
    const floorGeo = new THREE.PlaneGeometry(12, 12);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.18 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const gridMinor = new THREE.GridHelper(6, 60, 0xdfe3e8, 0xe7eaee);
    gridMinor.position.y = 0.0005;
    const gridMajor = new THREE.GridHelper(6, 6, 0xc5ccd4, 0xc5ccd4);
    gridMajor.position.y = 0.001;
    scene.add(gridMinor, gridMajor);

    // Robot
    const model = createUR10eModel();
    scene.add(model.root);
    modelRef.current = model;

    // Trajectory + TCP trail live in the robot base frame (meters, Z up)
    const pathGroup = new THREE.Group();
    model.baseFrame.add(pathGroup);
    pathGroupRef.current = pathGroup;
    const draftGroup = new THREE.Group();
    model.baseFrame.add(draftGroup);
    draftGroupRef.current = draftGroup;
    const reachGroup = new THREE.Group();
    reachGroup.name = "reachZone";
    model.baseFrame.add(reachGroup);
    reachGroupRef.current = reachGroup;

    const trailPositions = new Float32Array(TRAIL_MAX * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({ color: 0xf97316 });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine); // world space
    trailRef.current = { line: trailLine, positions: trailPositions, count: 0 };

    const paintScene = createPaintScene(model);
    paintRef.current = paintScene;
    // Glide the camera to a view of the part (cancelled as soon as the user touches the view)
    let glide: { t: number; from: THREE.Vector3; to: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3 } | null = null;
    focusRef.current = (part) => {
      const c = model.baseFrame.localToWorld(new THREE.Vector3(part.x, part.y, part.z));
      const away = new THREE.Vector3(c.x, 0, c.z).normalize(); // from the robot towards the part
      const a = (part.rotation * Math.PI) / 180;
      const front = new THREE.Vector3(Math.sin(a), -Math.cos(a), 0).transformDirection(model.baseFrame.matrixWorld);
      const across = new THREE.Vector3(front.z, 0, -front.x);
      if (across.dot(away) < -0.01) across.negate(); // look past the robot, not through it
      const up = part.mount === "upright" ? part.size / 2000 : 0;
      glide = {
        t: 0,
        from: camera.position.clone(),
        fromT: controls.target.clone(),
        toT: c.clone().addScaledVector(away, -0.06).setY(part.z + 0.13 + up),
        // Front towards the robot: look in from the side, clear of the arm
        to: c.clone().addScaledVector(front, front.dot(away) < 0 ? 0.42 : 0.8).addScaledVector(across, front.dot(away) < 0 ? 0.98 : 0.75).setY(part.z + 0.58),
      };
    };

    // Size to container (works for tabs / flex layouts, not only window resize)
    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    // --- Mouse editing: pick in screen space (points are small), drag on a plane ---
    const canvas = renderer.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const plane = new THREE.Plane();
    const hit = new THREE.Vector3();
    const baseUp = () => new THREE.Vector3(0, 0, 1).transformDirection(model.baseFrame.matrixWorld); // base Z in world
    const toWorld = (p: Vec) => model.baseFrame.localToWorld(new THREE.Vector3(p.x, p.y, p.z));
    const toLocal = (w: THREE.Vector3) => model.baseFrame.worldToLocal(w.clone());
    let drag: DragState | null = null;
    let downAt: { x: number; y: number } | null = null;
    // The first click of a double-click clears the selection; remember it so the new point goes after it
    let clearedSel: { index: number; at: number } | null = null;

    const setRay = (e: PointerEvent | MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
    };
    const pick = (e: PointerEvent | MouseEvent): { kind: "point" | "draft"; index: number } | null => {
      const r = canvas.getBoundingClientRect();
      const L = latest.current;
      const cands: { kind: "point" | "draft"; index: number; p: Vec }[] = [];
      if (L.onPointsChange) (L.points ?? []).forEach((p, i) => cands.push({ kind: "point", index: i, p }));
      if (L.onDraftChange && L.draftPoint) cands.push({ kind: "draft", index: -1, p: L.draftPoint });
      let best: { kind: "point" | "draft"; index: number } | null = null;
      let bestD = PICK_RADIUS_PX;
      for (const c of cands) {
        const v = toWorld(c.p).project(camera);
        if (v.z > 1) continue; // behind the camera
        const d = Math.hypot(r.left + ((v.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - v.y) / 2) * r.height - e.clientY);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      return best;
    };
    const snap = (v: number) => {
      const st = latest.current.snapMm / 1000;
      return Math.round(Math.round(v / st) * st * 10000) / 10000;
    };
    const labelAt = (e: PointerEvent, p: Vec) => {
      const r = containerRef.current?.getBoundingClientRect();
      if (r) actions.current.setDragLabel({ p, x: e.clientX - r.left, y: e.clientY - r.top });
    };

    // Drawing on the part
    let ink: Stroke | null = null;
    let inkStart: StrokePoint | null = null;
    const grab = (e: PointerEvent) => {
      (document.activeElement as HTMLElement | null)?.blur(); // so Enter ends the line instead of pressing a button
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    const paintDown = (e: PointerEvent): boolean => {
      const P = paintLatest.current;
      if (!P.paint || !P.onStrokesChange || P.tool === "view" || e.button !== 0) return false;
      setRay(e);
      const at = paintScene.pick(raycaster);
      if (!at) return false; // outside the part: turn the camera
      if (paintScene.simulating) paintScene.reset();
      grab(e);
      const strokes = P.paint.strokes;
      if (P.tool === "draw") {
        ink = [at];
        inkStart = at;
        paintScene.preview(ink);
      } else if (P.tool === "points") {
        const open = lineOpen.current && strokes.length > 0;
        commitStrokes(open ? [...strokes.slice(0, -1), [...strokes[strokes.length - 1], at]] : [...strokes, [at]]);
        lineOpen.current = true;
      } else {
        const i = paintScene.strokeAt(at);
        if (i >= 0) commitStrokes(strokes.filter((_, k) => k !== i));
      }
      return true;
    };
    const paintMove = (e: PointerEvent): boolean => {
      const P = paintLatest.current;
      if (!P.paint || !P.onStrokesChange) return false;
      if (P.tool === "view" || (e.buttons && !ink)) return true;
      setRay(e);
      const at = paintScene.pick(raycaster);
      canvas.style.cursor = at || ink ? "crosshair" : "";
      if (!ink || !at) return true;
      if (e.shiftKey) ink = [inkStart!, at];
      else {
        const last = ink[ink.length - 1];
        if (faceOf(at) === faceOf(last) && Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.012) return true;
        ink.push(at);
      }
      paintScene.preview(ink);
      return true;
    };
    const paintUp = (e: PointerEvent) => {
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      controls.enabled = true;
      if (!ink) return;
      const s = simplify(ink, 0.006);
      ink = null;
      const P = paintLatest.current;
      if (e.type === "pointerup" && P.paint && s.length > 1) commitStrokes([...P.paint.strokes, s]);
      else paintScene.preview();
    };

    const onPointerDown = (e: PointerEvent) => {
      glide = null;
      if (paintDown(e)) return;
      if (!latest.current.editing || e.button !== 0) return;
      downAt = { x: e.clientX, y: e.clientY };
      const target = pick(e);
      if (!target) return;
      const L = latest.current;
      const src = target.kind === "draft" ? L.draftPoint! : (L.points ?? [])[target.index];
      const W = toWorld(src);
      const vertical = e.shiftKey || L.heightMode;
      if (vertical) {
        const n = camera.getWorldDirection(new THREE.Vector3());
        const up = baseUp();
        n.addScaledVector(up, -n.dot(up));
        if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
        plane.setFromNormalAndCoplanarPoint(n.normalize(), W);
      } else {
        plane.setFromNormalAndCoplanarPoint(baseUp(), W);
      }
      setRay(e);
      if (!raycaster.ray.intersectPlane(plane, hit)) return;
      if (target.kind === "point") {
        actions.current.pushUndo();
        actions.current.setSelected(target.index);
      }
      drag = {
        kind: target.kind,
        index: target.index,
        vertical,
        offset: W.clone().sub(hit),
        working: (L.points ?? []).map((p) => ({ ...p })),
        start: { x: src.x, y: src.y, z: src.z },
      };
      controls.enabled = false;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      labelAt(e, drag.start);
      e.preventDefault();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (paintMove(e)) return;
      if (!latest.current.editing) {
        canvas.style.cursor = "";
        return;
      }
      if (!drag) {
        canvas.style.cursor = pick(e) ? "grab" : "";
        return;
      }
      setRay(e);
      if (!raycaster.ray.intersectPlane(plane, hit)) return;
      const Lp = toLocal(hit.add(drag.offset));
      const s0 = drag.start;
      const p: Vec = drag.vertical
        ? { x: s0.x, y: s0.y, z: Math.max(0, snap(Lp.z)) }
        : { x: snap(Lp.x), y: snap(Lp.y), z: s0.z };
      if (drag.kind === "draft") latest.current.onDraftChange?.(p);
      else {
        drag.working[drag.index] = { ...drag.working[drag.index], ...p };
        latest.current.onPointsChange?.([...drag.working]);
      }
      labelAt(e, p);
    };

    const endDrag = (e: PointerEvent) => {
      if (paintLatest.current.paint) return paintUp(e);
      const wasDrag = !!drag;
      if (drag) {
        drag = null;
        controls.enabled = true;
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
        canvas.style.cursor = "grab";
        actions.current.setDragLabel(null);
      }
      // A click (not an orbit drag) on empty space clears the selection
      if (!wasDrag && downAt && latest.current.editing && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4 && !pick(e)) {
        if (latest.current.sel !== null) clearedSel = { index: latest.current.sel, at: performance.now() };
        actions.current.setSelected(null);
      }
      downAt = null;
    };

    const onDoubleClick = (e: MouseEvent) => {
      const L = latest.current;
      if (!L.editing || !L.onPointsChange || pick(e)) return;
      const pts = L.points ?? [];
      const after = L.sel ?? (clearedSel && performance.now() - clearedSel.at < 600 && clearedSel.index < pts.length ? clearedSel.index : null);
      clearedSel = null;
      const ref = after !== null ? pts[after] : pts[pts.length - 1];
      const height = ref?.z ?? DEFAULT_NEW_POINT.z;
      plane.setFromNormalAndCoplanarPoint(baseUp(), toWorld({ x: 0, y: 0, z: height }));
      setRay(e);
      if (!raycaster.ray.intersectPlane(plane, hit)) return;
      const Lp = toLocal(hit);
      actions.current.insertPoint({ x: snap(Lp.x), y: snap(Lp.y), z: height }, after);
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("dblclick", onDoubleClick);

    if (process.env.NODE_ENV !== "production") {
      (window as TwinWindow).__COBOT_TWIN = { model, camera, paint: paintScene };
    }

    // Render loop: ease joints toward the latest live sample
    const current = [...DEFAULT_JOINTS];
    const clock = new THREE.Clock();
    const tcpWorld = new THREE.Vector3();
    const lastTrail = new THREE.Vector3(Infinity, Infinity, Infinity);
    let wasLive = false;
    let frameId = 0;
    let lastHud = 0;
    let hudKey = "";

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);

      const pose = livePoseRef?.current;
      const isLive = !!pose && Date.now() - (pose.receivedAt ?? 0) < LIVE_TIMEOUT_MS && pose.q?.length === 6;
      if (isLive !== wasLive) {
        wasLive = isLive;
        setLive(isLive);
      }
      // While designing a paint job the arm waits above the part instead of following the real robot
      const designing = !!paintLatest.current.onStrokesChange;
      const sim = paintScene.update(dt, current, isLive && !designing ? { gun: pose!.gun } : null);
      const target = sim?.q ?? (isLive ? pose!.q : current);
      // The simulation places the arm exactly; everything else is eased
      const k = sim?.rigid ? 1 : 1 - Math.exp(-(sim ? 5 : SMOOTHING) * dt);
      for (let i = 0; i < 6; i++) current[i] += (target[i] - current[i]) * k;
      model.setJoints(current);

      // Trail of where the tool actually went (only while live)
      if (trailRef.current) trailRef.current.line.visible = !paintScene.active;
      if (isLive && trailRef.current && !paintScene.active) {
        model.tool.getWorldPosition(tcpWorld);
        if (tcpWorld.distanceTo(lastTrail) > TRAIL_MIN_STEP) {
          const t = trailRef.current;
          if (t.count >= TRAIL_MAX) {
            t.positions.copyWithin(0, 3); // drop oldest
            t.count = TRAIL_MAX - 1;
          }
          t.positions.set([tcpWorld.x, tcpWorld.y, tcpWorld.z], t.count * 3);
          t.count++;
          t.line.geometry.setDrawRange(0, t.count);
          (t.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          lastTrail.copy(tcpWorld);
        }
      }

      if (paintScene.active && performance.now() - lastHud > 100) {
        lastHud = performance.now();
        setNoGunSignal(isLive && !designing && !pose!.gun);
        const h = paintScene.hud();
        const key = JSON.stringify(h);
        if (key !== hudKey) {
          hudKey = key;
          setHud(h);
        }
      }

      if (glide) {
        glide.t = Math.min(1, glide.t + dt / 1.4);
        const e = glide.t < 0.5 ? 4 * glide.t ** 3 : 1 - (-2 * glide.t + 2) ** 3 / 2;
        camera.position.lerpVectors(glide.from, glide.to, e);
        controls.target.lerpVectors(glide.fromT, glide.toT, e);
        if (glide.t >= 1) glide = null;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", endDrag);
      canvas.removeEventListener("pointercancel", endDrag);
      canvas.removeEventListener("dblclick", onDoubleClick);
      controls.dispose();
      paintScene.dispose();
      paintRef.current = null;
      focusRef.current = null;
      model.dispose();
      envTarget.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      [gridMinor, gridMajor].forEach((g) => {
        g.geometry.dispose();
        (g.material as THREE.Material).dispose();
      });
      disposeGroup(pathGroup);
      disposeGroup(draftGroup);
      draftGroupRef.current = null;
      disposeGroup(reachGroup);
      reachGroupRef.current = null;
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      modelRef.current = null;
      pathGroupRef.current = null;
      trailRef.current = null;
      const w = window as TwinWindow;
      if (w.__COBOT_TWIN?.model === model) delete w.__COBOT_TWIN;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Reach zone: for the sides being painted, or for the way the tool points at the waypoints ---
  const faces = paint ? usedFaces(paint.strokes) : [];
  const reachKey = JSON.stringify(
    paint
      ? { part: { ...paint.part, size: 0, z: 0 }, gun: paint.gun, faces }
      : { roll: points?.[0]?.roll ?? TOOL_DOWN.rx, pitch: points?.[0]?.pitch ?? TOOL_DOWN.ry, yaw: points?.[0]?.yaw ?? TOOL_DOWN.rz, x: points?.[0]?.x ?? 0, y: points?.[0]?.y ?? -1 }
  );
  const reach = useMemo(() => {
    const k = JSON.parse(reachKey);
    if (k.part) return paintZone(k.part, k.gun, k.faces);
    const aim = new THREE.Vector3(0, 0, 1).applyQuaternion(rotationOf(k)).applyAxisAngle(new THREE.Vector3(0, 0, 1), -Math.atan2(k.y, k.x));
    return reachZone({ aims: [[aim]], length: 0, minZ: SAFE_LIMITS.minZ, maxZ: SAFE_LIMITS.maxZ });
  }, [reachKey]);
  const farMm = Math.round(Math.max(0, ...reach.map((r) => r.max)) * 100) * 10;
  useEffect(() => {
    const g = reachGroupRef.current;
    if (!g) return;
    disposeGroup(g);
    buildReachZone(g, reach);
  }, [reach]);
  useEffect(() => {
    if (reachGroupRef.current) reachGroupRef.current.visible = showReach;
  }, [showReach]);

  // --- Paint job: part, gun and strokes ---
  const saved = paint?.spray && paint.spray.length === points?.length ? { waypoints: points, spray: paint.spray } : null;
  const paintKey = JSON.stringify([paint ?? null, saved]);
  useEffect(() => {
    paintRef.current?.setJob(paint ?? null, saved);
    if (!paint) setHud(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paintKey]);
  useEffect(() => {
    if (painting && paint) focusRef.current?.(paint.part);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [painting, paint?.part.mount, paint?.part.rotation]);
  useEffect(() => paintRef.current?.setSpeed(simSpeed), [simSpeed]);

  // --- Trajectory: waypoints + path, redrawn when the selected task changes ---
  const pointsKey = JSON.stringify(points ?? []);
  const invalidKey = invalidIndexes ? [...invalidIndexes].join(",") : "";
  // Trajectory changed (e.g. another task selected): clear the old tool trail. Not while dragging points.
  const trailResetKey = editing ? "editing" : pointsKey;
  useEffect(() => {
    if (trailRef.current) {
      trailRef.current.count = 0;
      trailRef.current.line.geometry.setDrawRange(0, 0);
    }
  }, [trailResetKey]);
  useEffect(() => {
    const group = pathGroupRef.current;
    if (!group) return;
    disposeGroup(group);

    if (!points?.length || painting) return; // paint mode draws its own path

    const vecs = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));

    const pathGeo = new THREE.BufferGeometry().setFromPoints(vecs);
    const path = new THREE.Line(
      pathGeo,
      new THREE.LineDashedMaterial({ color: 0x0d9488, dashSize: 0.012, gapSize: 0.008 })
    );
    path.computeLineDistances();
    group.add(path);

    const sphereGeo = new THREE.SphereGeometry(0.008, 20, 14);
    vecs.forEach((v, i) => {
      const isStart = i === 0;
      const isEnd = i === vecs.length - 1 && vecs.length > 1;
      const bad = invalidIndexes?.has(i);
      const isSel = i === sel;
      const color = isStart ? 0xef4444 : isEnd ? 0x22c55e : 0x14b8a6;
      const m = new THREE.Mesh(
        sphereGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: isSel ? 0.6 : 0.15 })
      );
      m.position.copy(v);
      m.scale.setScalar(isSel ? 1.9 : isStart || isEnd ? 1.4 : 1);
      group.add(m);
      if (bad || isSel) {
        // Halo: red = fails safety checks, blue = selected
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(isSel ? 0.024 : 0.018, 20, 14),
          new THREE.MeshBasicMaterial({ color: bad ? 0xdc2626 : 0x3b82f6, transparent: true, opacity: 0.25, depthWrite: false })
        );
        halo.position.copy(v);
        group.add(halo);
      }
      if (isSel) {
        // Height guide for the selected point
        const drop = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([v, new THREE.Vector3(v.x, v.y, 0)]),
          new THREE.LineDashedMaterial({ color: 0x3b82f6, dashSize: 0.01, gapSize: 0.008 })
        );
        drop.computeLineDistances();
        group.add(drop);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.016, 0.024, 32),
          new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.position.set(v.x, v.y, 0.001);
        group.add(ring);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, invalidKey, sel, painting]);

  // --- Draft point: ghost marker, drop line to the floor, dashed link from the last waypoint ---
  const lastPoint = points?.length ? points[points.length - 1] : null;
  const draftKey = JSON.stringify([draftPoint ?? null, lastPoint && [lastPoint.x, lastPoint.y, lastPoint.z], !!draftInvalid]);
  useEffect(() => {
    const group = draftGroupRef.current;
    if (!group) return;
    disposeGroup(group);
    if (!draftPoint) return;

    const color = draftInvalid ? 0xef4444 : 0xf59e0b;
    const v = new THREE.Vector3(draftPoint.x, draftPoint.y, draftPoint.z);

    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.014, 24, 16),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 })
    );
    marker.position.copy(v);
    group.add(marker);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 24, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false })
    );
    halo.position.copy(v);
    group.add(halo);

    // Vertical line to the floor + shadow ring: makes the height readable in 3D
    const drop = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([v, new THREE.Vector3(v.x, v.y, 0)]),
      new THREE.LineDashedMaterial({ color, dashSize: 0.01, gapSize: 0.008, transparent: true, opacity: 0.7 })
    );
    drop.computeLineDistances();
    group.add(drop);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.016, 0.024, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.position.set(v.x, v.y, 0.001); // ring lies in the base XY plane (the floor)
    group.add(ring);

    if (lastPoint) {
      const link = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(lastPoint.x, lastPoint.y, lastPoint.z), v]),
        new THREE.LineDashedMaterial({ color, dashSize: 0.012, gapSize: 0.008 })
      );
      link.computeLineDistances();
      group.add(link);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  const selPoint = sel !== null ? points[sel] : null;
  const setSelAxis = (axis: "x" | "y" | "z", mm: number) => {
    if (sel === null) return;
    commitPoints(points.map((p, k) => (k === sel ? { ...p, [axis]: Math.round(mm * 10) / 10000 } : p)));
  };
  const addFromToolbar = () => {
    const pts = points ?? [];
    const ref = sel !== null ? pts[sel] : pts[pts.length - 1];
    insertPoint(ref ? { x: ref.x - 0.05, y: ref.y, z: ref.z } : draftPoint ?? DEFAULT_NEW_POINT, sel);
  };

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: overlayFs ? "fixed" : "relative",
        ...(overlayFs ? { inset: 0, zIndex: 1000 } : {}),
        width: overlayFs ? "100vw" : "100%",
        height: overlayFs ? "100vh" : "100%",
        minHeight: 300,
        background: "#f4f6f9",
        isolation: "isolate", // keep the overlay buttons' z-index inside the viewer (menus on the page stay on top)
        ...style,
      }}
    >
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
      <div
        style={{
          position: "absolute",
          top: 10,
          left: 10,
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "3px 10px",
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 600,
          background: "rgba(255,255,255,0.85)",
          border: "1px solid #e5e7eb",
          color: live && !drawable ? "#047857" : "#6b7280",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: live && !drawable ? "#10b981" : "#9ca3af",
          }}
        />
        {hud && hud.state !== "idle" ? "Simulation" : drawable ? "Paint preview" : live ? "Live · UR10e" : painting ? "Offline · paint preview" : "Offline · idle pose"}
      </div>

      <div className="absolute right-2.5 top-2.5 z-10 flex gap-1.5">
      <button
        type="button"
        onClick={() => setShowReach((v) => !v)}
        aria-pressed={showReach}
        title={`${showReach ? "Hide" : "Show"} the space the arm reaches ${paint ? "to paint the drawn sides" : "with the tool turned like this"}`}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shadow-sm ${
          showReach ? "border-indigo-200 bg-indigo-50/90 text-indigo-700" : "border-gray-200 bg-white/90 text-gray-500 hover:bg-white"
        }`}
      >
        <CircleDashed size={15} /> Reach
      </button>
      <button
        type="button"
        onClick={toggleFullscreen}
        title={fullscreen ? "Exit full screen (Esc)" : onPointsChange ? "Full screen: edit points with the mouse" : "Full screen"}
        aria-label={fullscreen ? "Exit full screen" : "Full screen"}
        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white/90 px-2.5 py-1.5 text-xs font-medium text-gray-700 shadow-sm hover:bg-white"
      >
        {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        {fullscreen ? "Exit" : onPointsChange ? "Full screen · edit" : "Full screen"}
      </button>
      </div>

      {painting && hud && (
        <>
          {drawable && (
            <PaintToolbar
              tool={tool}
              onTool={chooseTool}
              canUndo={strokeUndoCount > 0}
              onUndo={undoStroke}
              canClear={paint.strokes.length > 0}
              onClear={() => {
                lineOpen.current = false;
                commitStrokes([]);
              }}
            />
          )}
          <PaintReadout hud={hud} part={paint.part} target={paint.gun.target} color={paint.gun.color} />
          {noGunSignal && (
            <div role="status" className="absolute bottom-20 left-1/2 z-10 w-[min(26rem,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-sm">
              The robot bridge is running an old version, so live spraying and glue use are not shown. Restart <code>rtde_test.py</code>.
            </div>
          )}
          <PaintPlayer
            hud={hud}
            ready={paint.strokes.some((s) => s.length > 1)}
            speed={simSpeed}
            onPlay={() => paintRef.current?.play()}
            onPause={() => paintRef.current?.pause()}
            onReset={() => paintRef.current?.reset()}
            onSpeed={setSimSpeed}
          />
        </>
      )}

      {editing && (
        <div className="absolute left-1/2 top-2.5 z-10 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white/95 px-3 py-2 text-xs text-gray-600 shadow-sm">
          <div className="inline-flex rounded-md border border-gray-200 p-0.5" role="group" aria-label="Drag mode">
            <ToolbarToggle active={!heightMode} onClick={() => setHeightMode(false)} title="Drag moves points across the table (X/Y)">
              <Move size={14} /> Move X/Y
            </ToolbarToggle>
            <ToolbarToggle active={heightMode} onClick={() => setHeightMode(true)} title="Drag moves points up and down (Z). Or hold Shift">
              <ArrowDownUp size={14} /> Height Z
            </ToolbarToggle>
          </div>
          <div className="inline-flex items-center gap-1">
            Snap
            <div className="inline-flex rounded-md border border-gray-200 p-0.5">
              {[1, 5, 10].map((st) => (
                <ToolbarToggle key={st} active={snapMm === st} onClick={() => setSnapMm(st)}>
                  {st} mm
                </ToolbarToggle>
              ))}
            </div>
          </div>
          {onPointsChange && (
            <>
              <button type="button" onClick={addFromToolbar} className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-teal-700 hover:bg-teal-50">
                <Plus size={14} /> Add point
              </button>
              <button
                type="button"
                onClick={undo}
                disabled={undoCount === 0}
                title="Undo (Ctrl+Z)"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-40"
              >
                <Undo2 size={14} /> Undo
              </button>
            </>
          )}
          <span className="hidden text-gray-400 lg:inline">
            Drag a point · Shift+drag = height · Double-click = new point · Del = remove
          </span>
        </div>
      )}

      {editing && selPoint && onPointsChange && (
        <div className="absolute bottom-3 left-3 z-10 w-72 rounded-xl border border-gray-200 bg-white/95 p-3 shadow-lg">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Previous point" disabled={sel === 0} onClick={() => setSelected((sel ?? 0) - 1)} className="rounded p-1 hover:bg-gray-100 disabled:opacity-30">
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm font-semibold text-gray-800">
                Point {sel! + 1} <span className="font-normal text-gray-400">/ {points.length}</span>
              </span>
              <button type="button" aria-label="Next point" disabled={sel === points.length - 1} onClick={() => setSelected((sel ?? 0) + 1)} className="rounded p-1 hover:bg-gray-100 disabled:opacity-30">
                <ChevronRight size={16} />
              </button>
            </div>
            {invalidIndexes?.has(sel!) && <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">unsafe</span>}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["x", "y", "z"] as const).map((a) => (
              <NumberField
                key={a}
                compact
                label={a === "z" ? "Z (mm)" : `${a.toUpperCase()} (mm)`}
                ariaLabel={`Selected point ${a.toUpperCase()} in millimetres`}
                step={snapMm}
                invalid={invalidIndexes?.has(sel!)}
                value={selPoint[a] * 1000}
                onChange={(v) => setSelAxis(a, v)}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between">
            <button type="button" onClick={() => insertPoint({ x: selPoint.x - 0.05, y: selPoint.y, z: selPoint.z }, sel)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50">
              <Plus size={13} /> Insert after
            </button>
            <button type="button" onClick={() => deletePoint(sel!)} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50">
              <Trash2 size={13} /> Delete
            </button>
          </div>
        </div>
      )}

      {editing && !selPoint && onPointsChange && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-lg bg-white/90 px-3 py-2 text-xs text-gray-500 shadow-sm">
          Click a point to select it
        </div>
      )}

      {fullscreen && footer && !painting && (
        <div className="absolute bottom-10 left-1/2 z-10 max-w-[50%] -translate-x-1/2 rounded-lg bg-white/95 px-3 py-1.5 text-xs shadow-sm">{footer}</div>
      )}

      {dragLabel && (
        <div
          className="pointer-events-none absolute z-20 whitespace-nowrap rounded-md bg-gray-900/85 px-2 py-1 text-[11px] font-medium tabular-nums text-white"
          style={{ left: dragLabel.x + 14, top: dragLabel.y + 14 }}
        >
          X {(dragLabel.p.x * 1000).toFixed(0)} · Y {(dragLabel.p.y * 1000).toFixed(0)} · Z {(dragLabel.p.z * 1000).toFixed(0)} mm
        </div>
      )}

      <div
        style={{
          position: "absolute",
          bottom: 8,
          right: 10,
          fontSize: 11,
          color: "#6b7280",
          pointerEvents: "none",
          display: painting ? "none" : "flex",
          gap: 10,
        }}
      >
        <span><b style={{ color: "#ef4444" }}>●</b> start</span>
        <span><b style={{ color: "#22c55e" }}>●</b> end</span>
        <span><b style={{ color: "#f97316" }}>━</b> tool path</span>
        {draftPoint && <span><b style={{ color: draftInvalid ? "#ef4444" : "#f59e0b" }}>●</b> new point</span>}
        {editing && sel !== null && <span><b style={{ color: "#3b82f6" }}>●</b> selected</span>}
        {showReach && <span><b style={{ color: "#6366f1" }}>◌</b> {paint ? "can be painted" : "arm reach"} up to {farMm} mm</span>}
      </div>
    </div>
  );
};

/**
 * Faded "wall" around the space the arm reaches (see lib/paint/reach), with the space that is too close to the base in red.
 * Built in the UR base frame (metres, Z up).
 */
function buildReachZone(group: THREE.Group, rings: ReachRing[]) {
  if (rings.length < 2) return;
  const WALL = 0x6366f1;
  const profile = rings.map((r) => new THREE.Vector2(r.max, r.z));

  // LatheGeometry turns around Y: rotate so that its axis is the base Z axis
  const shell = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 72),
    new THREE.MeshBasicMaterial({ color: WALL, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false })
  );
  shell.rotation.x = Math.PI / 2;
  shell.renderOrder = -1;
  group.add(shell);

  const lineMat = new THREE.LineBasicMaterial({ color: WALL, transparent: true, opacity: 0.22, depthWrite: false });
  const line = (pts: THREE.Vector3[], mat: THREE.Material) => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
    if (mat instanceof THREE.LineDashedMaterial) l.computeLineDistances();
    group.add(l);
  };
  const circle = (r: number, z: number, n = 128) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z);
    });

  // Rings (every 200 mm of height) and meridians: make the wall readable from any angle
  rings.forEach((r, i) => {
    if (i && (i % 4 === 0 || i === rings.length - 1)) line(circle(r.max, r.z), lineMat);
  });
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    line(rings.map((r) => new THREE.Vector3(r.max * Math.cos(a), r.max * Math.sin(a), r.z)), lineMat);
  }

  // Seen from above on the floor: the widest reach, and the space around the base that is too close
  const far = Math.max(...rings.map((r) => r.max)), near = Math.min(...rings.map((r) => r.min));
  line(circle(far, 0.002, 160), new THREE.LineDashedMaterial({ color: WALL, dashSize: 0.03, gapSize: 0.02, transparent: true, opacity: 0.6 }));
  const keepOut = new THREE.Mesh(
    new THREE.CircleGeometry(near, 64),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })
  );
  keepOut.position.z = 0.0015;
  group.add(keepOut);
  line(circle(near, 0.002, 64), new THREE.LineDashedMaterial({ color: 0xef4444, dashSize: 0.02, gapSize: 0.015, transparent: true, opacity: 0.45 }));

  group.traverse((o) => {
    o.castShadow = false;
    o.receiveShadow = false;
  });
}

function ToolbarToggle({ active, onClick, title, children }: { active: boolean; onClick: () => void; title?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium ${active ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-100"}`}
    >
      {children}
    </button>
  );
}

function roundVec(p: Vec): Vec {
  const r = (v: number) => Math.round(v * 10000) / 10000; // 0.1 mm
  return { x: r(p.x), y: r(p.y), z: r(p.z) };
}

function disposeGroup(group: THREE.Group) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x));
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  group.clear();
}

export default Trajectory3DViewer;
