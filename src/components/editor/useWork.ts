"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Cobot, Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import api from "@/app/services/api";
import { useDraft } from "@/hooks/use-draft";
import { useCobotSocket } from "@/hooks/useCobotSocket";
import { useGlue } from "@/hooks/useGlue";
import { planApproach } from "@/lib/paint/approach";
import { checkPath, findPlace, PAINT_LIMITS, pathIsClear } from "@/lib/paint/clearance";
import { estimatePaint } from "@/lib/paint/deposit";
import { DEFAULT_PART, faceLabel, partLabel, type Face, type PartConfig } from "@/lib/paint/parts";
import { autoCover, buildPlan, DEFAULT_GUN, usedFaces, withoutFaces, type GunConfig, type PaintJob, type Stroke } from "@/lib/paint/plan";
import {
  DEFAULT_PARAMS, generatePattern, suggestName, toWaypoint, TOOL_DOWN, type Orientation, type PatternKind, type PatternParams, type Vec3, type Waypoint,
} from "@/lib/trajectory/patterns";
import { analyzeTrajectory, type Issue } from "@/lib/trajectory/safety";
import { pathSeconds } from "@/lib/trajectory/timing";

export type Mode = "pattern" | "custom" | "paint";
export type OrientationMode = "down" | "robot";

const UNDO_LIMIT = 80;

/** The trajectory that is being made: what was typed and drawn, the path that comes out of it, and what the checks say. */
export function useWork(cobotReference: string, initial?: Trajectory) {
  const [name, setNameOnly] = useState(initial?.name ?? "");
  const [nameEdited, setNameEdited] = useState(!!initial);
  const [mode, setMode] = useState<Mode>(initial ? (initial.paint ? "paint" : "custom") : "pattern");
  // Paint: the part on its stand, the gun, and the lines drawn on the part
  const [part, setPart] = useState<PartConfig>(initial?.paint?.part ?? DEFAULT_PART);
  const [gun, setGun] = useState<GunConfig>(initial?.paint?.gun ?? DEFAULT_GUN);
  const [drawn, setDrawn] = useState<Stroke[]>(initial?.paint?.strokes ?? []);
  const [auto, setAuto] = useState<Face[] | null>(null); // passes follow the part and gun until edited by hand
  const [kind, setKind] = useState<PatternKind>("circle");
  const [params, setParams] = useState<PatternParams>(DEFAULT_PARAMS);
  const [orientationMode, setOrientationMode] = useState<OrientationMode>("down");
  const [customPoints, setCustomPoints] = useState<Waypoint[]>(initial && !initial.paint ? initial.configuration : []);
  /** The next point, before it is added (metres, base frame). */
  const [draft, setDraft] = useState<Vec3 | null>(null);

  const setName = (v: string) => {
    setNameOnly(v);
    setNameEdited(true);
  };

  // New jobs start with a glue that exists
  const tanks = useGlue(cobotReference).data?.tanks;
  useEffect(() => {
    if (initial || !tanks?.length) return;
    setGun((g) => (tanks.some((t) => t.color === g.color) ? g : { ...g, color: tanks[0].color }));
  }, [initial, tanks]);

  // --- The real arm: for "use robot position", teaching, and the picture ---
  const { livePoseRef } = useCobotSocket(decodeURIComponent(cobotReference), null);
  const [robotTcp, setRobotTcp] = useState<number[] | null>(null);
  const [robotQ, setRobotQ] = useState<number[] | null>(null);
  useEffect(() => {
    const keep = (next: number[] | null, step: number) => (before: number[] | null) =>
      next && before && !next.some((v, i) => Math.abs(v - before[i]) > step) ? before : next; // no render for nothing
    const id = setInterval(() => {
      const p = livePoseRef.current;
      const fresh = p && Date.now() - (p.receivedAt ?? 0) < 1500;
      setRobotTcp(keep(fresh ? p.tcp : null, 1e-4));
      setRobotQ(keep(fresh ? p.q : null, 0.01));
    }, 300);
    return () => clearInterval(id);
  }, [livePoseRef]);
  const robotLive = !!robotTcp;

  const orientation: Orientation = orientationMode === "robot" && robotTcp ? { rx: robotTcp[3], ry: robotTcp[4], rz: robotTcp[5] } : TOOL_DOWN;

  // --- The path ---
  const patternPoints = useMemo(
    () => generatePattern(kind, params).map((p) => toWaypoint(p, orientation)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, params, orientation.rx, orientation.ry, orientation.rz]
  );
  const strokes = useMemo(() => (auto ? autoCover(part, gun, auto) : drawn), [auto, part, gun, drawn]);
  const paintPlan = useMemo(() => buildPlan(part, gun, strokes), [part, gun, strokes]);
  const estimate = useMemo(() => (mode === "paint" ? estimatePaint(part, gun, paintPlan, strokes) : null), [mode, part, gun, paintPlan, strokes]);
  const paint = useMemo(() => (mode === "paint" ? { part, gun, strokes } : null), [mode, part, gun, strokes]);
  const points = mode === "paint" ? paintPlan.waypoints : mode === "pattern" ? patternPoints : customPoints;
  const seconds = useMemo(() => pathSeconds(points), [points]);

  useEffect(() => {
    if (nameEdited) return;
    if (mode === "pattern") setNameOnly(suggestName(kind, params));
    if (mode === "paint") setNameOnly(`Paint ${partLabel(part.kind).toLowerCase()} ${part.size}mm`);
  }, [kind, params, mode, nameEdited, part.kind, part.size]);

  // --- Checks ---
  // What is mounted, for plain moves; undefined until it is known
  const [toolLength, setToolLength] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    api
      .get<Cobot>(`/cobots/${cobotReference}`)
      .then(({ data }) => setToolLength(data.toolLength))
      .catch(() => undefined); // checked as a bare flange, and the page says so
  }, [cobotReference]);

  const analysis = useMemo(() => {
    if (mode !== "paint") {
      const tool = toolLength ?? 0;
      const a = analyzeTrajectory(points, robotTcp, robotQ, { tool });
      if (!points.length || a.issues.some((i) => i.severity === "error")) return a;
      // Every point is fine by itself: now the whole arm, on the way from one to the next
      const c = checkPath({ tool }, points);
      if (pathIsClear(c)) return a;
      const message = c.collisions.length ? "The arm would touch itself, its base or the table on this path" : "The arm cannot follow this path: it would have to stretch or turn too fast";
      return { ...a, issues: [...a.issues, { severity: "error", message, indexes: [...new Set([...c.collisions, ...c.unreachable, ...c.flips])] }] as Issue[] };
    }
    if (!points.length) return { ...analyzeTrajectory([]), issues: [{ severity: "error", message: "Draw at least one line on the part", indexes: [] }] as Issue[] };
    const a = analyzeTrajectory(points, robotTcp, robotQ, PAINT_LIMITS);
    const issues = [...a.issues];
    const c = checkPath(part, points);
    const fix = "Move the part into reach";
    if (paintPlan.blocked.length) {
      const all = paintPlan.blocked.length === usedFaces(strokes).length;
      const names = all ? "part" : paintPlan.blocked.map((f) => faceLabel(part, f).toLowerCase()).join(" and ");
      issues.push({ severity: "error", message: `The arm cannot paint the ${names} here without touching something or stretching too far. ${fix}${all ? "" : ", or remove those lines"}`, indexes: [...new Set([...c.unreachable, ...c.collisions, ...c.flips])] });
    } else if (!pathIsClear(c)) {
      issues.push({ severity: "error", message: `The arm cannot follow the whole path from one side to the next. ${fix}`, indexes: [...new Set([...c.unreachable, ...c.collisions, ...c.flips])] });
    }
    if (Math.hypot(part.x, part.y) - part.size / 2000 < 0.2) {
      issues.push({ severity: "error", message: "The part is too close to the robot base. Move it further away", indexes: [] });
    }
    if (robotQ && pathIsClear(c) && !planApproach(part, points, robotQ)) {
      issues.push({ severity: "warning", message: "The arm cannot get from where it is now to the start of this job without touching something. Before you run it, move it to an open space above the table", indexes: [] });
    }
    return { ...a, issues };
  }, [mode, points, robotTcp, robotQ, part, paintPlan, strokes, toolLength]);
  const errors = analysis.issues.filter((i) => i.severity === "error");
  const warnings = analysis.issues.filter((i) => i.severity === "warning");
  const errorKey = JSON.stringify(errors.flatMap((e) => e.indexes));
  const errorIndexes = useMemo(() => new Set<number>(JSON.parse(errorKey)), [errorKey]);

  /** Moves the part to the nearest place where the arm can do the whole job. False when there is none. */
  const placeInReach = () => {
    const jobFor = (p: PartConfig) => (auto ? autoCover(p, gun, auto) : strokes.length ? strokes : autoCover(p, gun));
    const p = findPlace(
      part,
      (c) => buildPlan(c, gun, jobFor(c)),
      (w) => !w.blocked.length && !analyzeTrajectory(w.waypoints, null, null, PAINT_LIMITS).issues.some((i) => i.severity === "error")
    );
    if (p) setPart(p);
    return !!p;
  };

  // --- Undo: one step back in what was drawn or moved ---
  const undoStack = useRef<{ mode: Mode; customPoints: Waypoint[]; drawn: Stroke[]; auto: Face[] | null; nameEdited: boolean; at: number; source: string }[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const now = useRef({ mode, customPoints, drawn, auto, nameEdited });
  useEffect(() => {
    now.current = { mode, customPoints, drawn, auto, nameEdited };
  });
  /** Call before a change. Quick changes from the same place, such as typing a number, count as one. */
  const remember = useCallback((source: string) => {
    const stack = undoStack.current, last = stack[stack.length - 1];
    const at = Date.now();
    if (last && source === "type" && last.source === "type" && at - last.at < 1200) return void (last.at = at);
    stack.push({ ...now.current, at, source });
    if (stack.length > UNDO_LIMIT) stack.shift();
    setUndoCount(stack.length);
  }, []);
  const undo = useCallback(() => {
    const before = undoStack.current.pop();
    setUndoCount(undoStack.current.length);
    if (!before) return;
    setMode(before.mode);
    setCustomPoints(before.customPoints);
    setDrawn(before.drawn);
    setAuto(before.auto);
    if (!before.nameEdited) setNameEdited(false); // the name follows the shape again
  }, []);

  /** Points changed by hand. A pattern that is changed by hand becomes plain points. */
  const editPoints = (next: Waypoint[]) => {
    if (mode === "pattern") {
      setMode("custom");
      setNameEdited(true);
    }
    setCustomPoints(next);
  };
  const editStrokes = (next: Stroke[]) => {
    remember("draw");
    setDrawn(next);
    setAuto(null);
  };
  const cover = (faces: Face[]) => {
    remember("cover");
    setAuto(faces);
  };

  // Sides that can be dropped so that the rest of the job works
  const { blocked } = paintPlan;
  const droppable = blocked.length < usedFaces(strokes).length ? blocked : [];
  const dropBlocked = () => {
    remember("drop");
    if (auto) setAuto(auto.filter((f) => !blocked.includes(f)));
    else setDrawn(withoutFaces(drawn, blocked));
  };

  // --- The next point ---
  useEffect(() => {
    if (mode !== "custom" || draft) return;
    const last = customPoints[customPoints.length - 1];
    setDraft(last ? { x: last.x, y: last.y, z: last.z } : robotTcp ? { x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] } : params.center);
  }, [mode, draft, customPoints, robotTcp, params.center]);
  const draftWaypoint = draft ? toWaypoint(draft, orientation) : null;
  const draftKey = JSON.stringify(draftWaypoint);
  const draftIssues = useMemo(() => {
    const next: Waypoint | null = JSON.parse(draftKey);
    if (!next) return [];
    return analyzeTrajectory([...customPoints, next], null, null, { tool: toolLength ?? 0 }).issues.filter((i) => i.indexes.includes(customPoints.length));
  }, [customPoints, toolLength, draftKey]);
  const draftBad = draftIssues.some((i) => i.severity === "error");
  const addPoint = (p: Waypoint) => {
    remember("add");
    setCustomPoints((pts) => [...pts, p]);
  };

  // --- Unfinished work stays in this browser ---
  const work = { name, nameEdited, mode, part, gun, drawn, auto, kind, params, customPoints };
  // The glue is filled in by itself, so a part and a gun only count once somebody paints
  const content = JSON.stringify([nameEdited ? name : null, mode === "paint" ? [part, gun, drawn, auto] : [kind, params, customPoints]]);
  const nothingPainted = mode === "paint" && !drawn.length && !auto; // only looked at the tab
  const [opened] = useState(content);
  const unfinished = useDraft(`draft:${cobotReference}:${initial?.id ?? "new"}`, work, content !== opened && !nothingPainted);
  const restore = (w: typeof work) => {
    setNameOnly(w.name);
    setNameEdited(w.nameEdited);
    setMode(w.mode);
    setPart(w.part);
    setGun(w.gun);
    setDrawn(w.drawn);
    setAuto(w.auto);
    setKind(w.kind);
    setParams(w.params);
    setCustomPoints(w.customPoints);
    unfinished.settle();
  };

  /** What is saved; `asCopy` keeps the original and gives this one another name. */
  const toSave = (asCopy: boolean) => {
    const job: PaintJob | null = mode === "paint" ? { version: 1, part, gun, strokes: strokes.filter((s) => s.length > 1), spray: paintPlan.spray } : null;
    const trimmed = name.trim();
    // `paint: null` also clears the paint job when it was turned into plain points
    return { name: asCopy && trimmed === initial?.name ? `${trimmed} (copy)` : trimmed, configuration: points, paint: job };
  };

  return {
    name, setName, setNameEdited, mode, setMode, kind, setKind, params, setParams, orientationMode, setOrientationMode,
    part, setPart, gun, setGun, strokes, editStrokes, cover, paint, paintPlan, estimate, tanks, blocked, droppable, dropBlocked, placeInReach,
    points, patternPoints, customPoints, setCustomPoints, editPoints, addPoint, seconds,
    draft, setDraft, draftWaypoint, draftIssues, draftBad,
    livePoseRef, robotTcp, robotLive, toolLength,
    analysis, errors, warnings, errorIndexes,
    remember, undo, canUndo: undoCount > 0,
    unfinished, restore, toSave,
  };
}
export type Work = ReturnType<typeof useWork>;
