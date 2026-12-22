"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Activity,
  ArrowDownUp,
  ArrowLeft,
  Circle,
  CircleCheck,
  CircleX,
  Copy,
  Crosshair,
  LocateFixed,
  Minus,
  Infinity as InfinityIcon,
  ListOrdered,
  MapPin,
  Pencil,
  Plus,
  Ruler,
  Save,
  SprayCan,
  Square,
  Timer,
  Tornado,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";
import { API_CONFIG } from "@/configs";
import { useCobotSocket } from "@/hooks/useCobotSocket";
import { useGlue } from "@/hooks/useGlue";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import NumberField from "./NumberField";
import WaypointTable from "./WaypointTable";
import PaintPanel from "./PaintPanel";
import { estimatePaint } from "@/lib/paint/deposit";
import { planApproach } from "@/lib/paint/approach";
import { checkPath, findPlace, PAINT_LIMITS, pathIsClear } from "@/lib/paint/clearance";
import { DEFAULT_PART, faceLabel, partLabel, type Face, type PartConfig } from "@/lib/paint/parts";
import { autoCover, buildPlan, DEFAULT_GUN, usedFaces, withoutFaces, type GunConfig, type PaintJob, type Stroke } from "@/lib/paint/plan";
import {
  DEFAULT_PARAMS,
  generatePattern,
  Orientation,
  PATTERNS,
  PatternKind,
  PatternParams,
  suggestName,
  toWaypoint,
  TOOL_DOWN,
  Vec3,
  Waypoint,
} from "@/lib/trajectory/patterns";
import { analyzeTrajectory, SAFE_LIMITS, type Issue } from "@/lib/trajectory/safety";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorAlert } from "@/components/feedback/states";

// Three.js runs client-side only
const Trajectory3DViewer = dynamic(() => import("@/components/Trajectory3DViewer"), { ssr: false });

const PATTERN_ICONS: Record<PatternKind, React.ReactNode> = {
  square: <Square size={20} />,
  circle: <Circle size={20} />,
  raster: <Activity size={20} />,
  spiral: <Tornado size={20} />,
  figure8: <InfinityIcon size={20} />,
  pickplace: <ArrowDownUp size={20} />,
};

const FIELD_META: Partial<Record<keyof PatternParams, { label: string; unit?: string; step: number; min: number; max: number }>> = {
  depth: { label: "Depth", unit: "mm", step: 10, min: 0, max: 600 },
  points: { label: "Points", step: 1, min: 3, max: 72 },
  rows: { label: "Passes", step: 1, min: 2, max: 20 },
  turns: { label: "Turns", step: 0.5, min: 0.5, max: 8 },
  drop: { label: "Height drop", unit: "mm", step: 10, min: -300, max: 300 },
  lift: { label: "Lift height", unit: "mm", step: 10, min: 10, max: 300 },
};

type Mode = "pattern" | "custom" | "paint";
type OrientationMode = "down" | "robot";

/** Creates a trajectory, or edits the one given as `initial`. */
export default function TrajectoryEditor({ initial }: { initial?: Trajectory }) {
  const router = useRouter();
  const cobotReference = useParams().reference as string;

  const [name, setName] = useState(initial?.name ?? "");
  const [nameEdited, setNameEdited] = useState(!!initial);
  const [mode, setMode] = useState<Mode>(initial ? (initial.paint ? "paint" : "custom") : "pattern");
  // Paint mode: part on the table, spray gun and the lines drawn on the part
  const [part, setPart] = useState<PartConfig>(initial?.paint?.part ?? DEFAULT_PART);
  const [gun, setGun] = useState<GunConfig>(initial?.paint?.gun ?? DEFAULT_GUN);
  const [drawn, setDrawn] = useState<Stroke[]>(initial?.paint?.strokes ?? []);
  const [auto, setAuto] = useState<Face[] | null>(null); // passes follow the part and gun until edited by hand
  const [kind, setKind] = useState<PatternKind>("circle");
  const [params, setParams] = useState<PatternParams>(DEFAULT_PARAMS);
  const [orientationMode, setOrientationMode] = useState<OrientationMode>("down");
  const [customPoints, setCustomPoints] = useState<Waypoint[]>(initial && !initial.paint ? initial.configuration : []);
  // Point being edited before it is added (metres, base frame); previewed in 3D
  const [draft, setDraft] = useState<Vec3 | null>(null);
  const [nudgeStep, setNudgeStep] = useState(10); // mm
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New jobs start with a glue that exists
  const tanks = useGlue(cobotReference).data?.tanks;
  useEffect(() => {
    if (initial || !tanks?.length) return;
    setGun((g) => (tanks.some((t) => t.color === g.color) ? g : { ...g, color: tanks[0].color }));
  }, [initial, tanks]);

  // --- Live robot pose (for "use robot position", teach-in and the 3D preview) ---
  const { livePoseRef } = useCobotSocket({});
  const [robotTcp, setRobotTcp] = useState<number[] | null>(null);
  const [robotQ, setRobotQ] = useState<number[] | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const p = livePoseRef.current;
      const fresh = p && Date.now() - (p.receivedAt ?? 0) < 1500;
      setRobotTcp((prev) => {
        const next = fresh ? p!.tcp : null;
        if (!next || !prev) return next;
        return next.some((v, i) => Math.abs(v - prev[i]) > 1e-4) ? next : prev; // avoid needless re-renders
      });
      setRobotQ((prev) => {
        const next = fresh ? p!.q : null;
        if (!next || !prev) return next;
        return next.some((v, i) => Math.abs(v - prev[i]) > 0.01) ? next : prev;
      });
    }, 300);
    return () => clearInterval(id);
  }, [livePoseRef]);
  const robotLive = !!robotTcp;

  const orientation: Orientation =
    orientationMode === "robot" && robotTcp ? { rx: robotTcp[3], ry: robotTcp[4], rz: robotTcp[5] } : TOOL_DOWN;

  // --- Waypoints ---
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

  useEffect(() => {
    if (nameEdited) return;
    if (mode === "pattern") setName(suggestName(kind, params));
    if (mode === "paint") setName(`Paint ${partLabel(part.kind).toLowerCase()} ${part.size}mm`);
  }, [kind, params, mode, nameEdited, part.kind, part.size]);

  const analysis = useMemo(() => {
    if (mode !== "paint") return analyzeTrajectory(points, robotTcp, robotQ);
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
  }, [mode, points, robotTcp, robotQ, part, paintPlan, strokes]);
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
  // Sides that can be dropped so that the rest of the job works
  const { blocked } = paintPlan;
  const droppable = blocked.length < usedFaces(strokes).length ? blocked : [];
  const dropBlocked = () => {
    if (auto) setAuto(auto.filter((f) => !blocked.includes(f)));
    else setDrawn(withoutFaces(drawn, blocked));
  };
  const [noPlaceFor, setNoPlaceFor] = useState<unknown>(null); // the plan for which no place was found
  const errors = analysis.issues.filter((i) => i.severity === "error");
  const warnings = analysis.issues.filter((i) => i.severity === "warning");
  const errorIndexes = useMemo(
    () => new Set(errors.flatMap((e) => e.indexes)),
    [errors]
  );

  const setParam = <K extends keyof PatternParams>(k: K, v: PatternParams[K]) => setParams((p) => ({ ...p, [k]: v }));
  const setCenter = (axis: "x" | "y" | "z", mm: number) =>
    setParams((p) => ({ ...p, center: { ...p.center, [axis]: mm / 1000 } }));

  const centerOnRobot = () => {
    if (!robotTcp) return;
    setParams((p) => ({ ...p, center: { x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] } }));
  };

  const switchToCustom = () => {
    setCustomPoints(patternPoints);
    setMode("custom");
    setNameEdited(true);
  };

  const addRobotPoint = () => {
    if (!robotTcp) return;
    setCustomPoints((pts) => [
      ...pts,
      toWaypoint({ x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] }, { rx: robotTcp[3], ry: robotTcp[4], rz: robotTcp[5] }),
    ]);
  };

  // --- Draft ("New point") editor ---
  useEffect(() => {
    if (mode !== "custom" || draft) return;
    const last = customPoints[customPoints.length - 1];
    setDraft(last ? { x: last.x, y: last.y, z: last.z } : robotTcp ? { x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] } : params.center);
  }, [mode, draft, customPoints, robotTcp, params.center]);

  const draftWaypoint = draft ? toWaypoint(draft, orientation) : null;
  const lastCustom = customPoints[customPoints.length - 1];
  const draftDistance = draft && lastCustom ? Math.hypot(draft.x - lastCustom.x, draft.y - lastCustom.y, draft.z - lastCustom.z) : null;
  const draftIssues = useMemo(() => {
    if (!draftWaypoint) return [];
    const idx = customPoints.length;
    return analyzeTrajectory([...customPoints, draftWaypoint], null).issues.filter((i) => i.indexes.includes(idx));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customPoints, draftWaypoint?.x, draftWaypoint?.y, draftWaypoint?.z, draftWaypoint?.roll, draftWaypoint?.pitch, draftWaypoint?.yaw]);
  const draftHasError = draftIssues.some((i) => i.severity === "error");

  const setDraftAxis = (axis: "x" | "y" | "z", mm: number) => setDraft((d) => (d ? { ...d, [axis]: mm / 1000 } : d));
  const nudge = (axis: "x" | "y" | "z", sign: 1 | -1) =>
    setDraft((d) => (d ? { ...d, [axis]: Math.round((d[axis] + (sign * nudgeStep) / 1000) * 10000) / 10000 } : d));
  const draftFromRobot = () => robotTcp && setDraft({ x: robotTcp[0], y: robotTcp[1], z: robotTcp[2] });
  const draftFromLast = () => lastCustom && setDraft({ x: lastCustom.x, y: lastCustom.y, z: lastCustom.z });

  const addDraft = () => {
    if (!draftWaypoint || draftHasError) return;
    setCustomPoints((pts) => [...pts, draftWaypoint]); // the draft stays where it is, ready to be nudged to the next spot
  };

  // Mouse edits in the fullscreen 3D view. Editing a pattern turns it into custom points.
  const editPointsIn3D = (next: Waypoint[]) => {
    if (mode === "pattern") {
      setMode("custom");
      setNameEdited(true);
    }
    setCustomPoints(next);
  };

  const canSave = name.trim().length > 0 && points.length > 0 && errors.length === 0 && !saving;

  const listHref = `/cobots/${cobotReference}?tab=trajectories`;

  const save = async (asCopy = false) => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const url = `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories`;
      const config = { headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` } };
      const paintJob: PaintJob | null =
        mode === "paint" ? { version: 1, part, gun, strokes: strokes.filter((s) => s.length > 1), spray: paintPlan.spray } : null;
      const trimmed = name.trim();
      const body = {
        name: asCopy && trimmed === initial?.name ? `${trimmed} (copy)` : trimmed,
        configuration: points,
        paint: paintJob, // null also clears the paint job when it was turned into plain points
      };
      if (initial && !asCopy) await axios.patch(`${url}/${initial.id}`, body, config);
      else await axios.post(`${url}/create`, body, config);
      router.push(listHref);
    } catch (err) {
      console.error("Error saving trajectory:", err);
      setError("Could not save the trajectory. Check that the backend is running and try again.");
      setSaving(false);
    }
  };

  const info = PATTERNS.find((p) => p.kind === kind)!;

  return (
    <div className="mx-auto max-w-7xl">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="icon" aria-label="Back to cobot">
            <Link href={initial ? listHref : `/cobots/${cobotReference}`}>
              <ArrowLeft />
            </Link>
          </Button>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">{initial ? "Edit trajectory" : "New trajectory"}</h1>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{decodeURIComponent(cobotReference)}</span>
              {robotLive ? (
                <Badge variant="success">
                  <span className="size-1.5 animate-pulse rounded-full bg-success" />
                  Robot connected
                </Badge>
              ) : (
                <Badge variant="secondary">Robot offline · preview only</Badge>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {initial && (
            <Button variant="outline" size="lg" onClick={() => save(true)} disabled={!canSave} title="Keep the original and save this as a new trajectory">
              <Copy /> Save as copy
            </Button>
          )}
          <Button
            onClick={() => save()}
            disabled={!canSave}
            size="lg"
            title={errors.length ? "Fix the errors before saving" : undefined}
          >
            <Save />
            {saving ? "Saving…" : initial ? "Save changes" : "Save trajectory"}
          </Button>
        </div>
      </div>

      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} className="mb-4" />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* ---------- Left: build ---------- */}
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <div className="grid gap-2">
              <Label htmlFor="trajectory-name">Name</Label>
              <Input
                id="trajectory-name"
                value={name}
                placeholder="e.g. Spray panel A"
                onChange={(e) => {
                  setName(e.target.value);
                  setNameEdited(true);
                }}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 rounded-lg bg-muted p-1 text-sm font-medium" role="tablist">
              <TabButton active={mode === "pattern"} onClick={() => setMode("pattern")} icon={<WandSparkles size={16} />}>
                Pattern
              </TabButton>
              <TabButton active={mode === "custom"} onClick={() => setMode("custom")} icon={<Pencil size={16} />}>
                Points
              </TabButton>
              <TabButton active={mode === "paint"} onClick={() => setMode("paint")} icon={<SprayCan size={16} />}>
                Paint
              </TabButton>
            </div>
          </Card>

          {mode === "paint" ? (
            <PaintPanel
              part={part}
              onPart={setPart}
              gun={gun}
              onGun={setGun}
              strokeCount={strokes.filter((s) => s.length > 1).length}
              blocked={paintPlan.blocked}
              onAuto={setAuto}
              onPlace={placeInReach}
              estimate={estimate}
              tanks={tanks}
              glueHref={`/cobots/${cobotReference}?tab=glue`}
            />
          ) : mode === "pattern" ? (
            <Card title="1. Choose a shape">
              <div className="grid grid-cols-3 gap-2">
                {PATTERNS.map((p) => (
                  <button
                    key={p.kind}
                    onClick={() => setKind(p.kind)}
                    className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-xs font-medium transition ${
                      kind === p.kind
                        ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                        : "border-border text-muted-foreground hover:border-input hover:bg-accent"
                    }`}
                  >
                    {PATTERN_ICONS[p.kind]}
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{info.description}</p>

              <h3 className="mb-2 mt-5 text-sm font-medium text-foreground">2. Size</h3>
              <div className="grid grid-cols-2 gap-3">
                <NumberField label={info.sizeLabel} unit="mm" step={10} min={10} max={800} value={params.size} onChange={(v) => setParam("size", v)} />
                {info.fields
                  .filter((f) => f !== "size" && f !== "closed")
                  .map((f) => {
                    const m = FIELD_META[f]!;
                    return (
                      <NumberField
                        key={f}
                        label={m.label}
                        unit={m.unit}
                        step={m.step}
                        min={m.min}
                        max={m.max}
                        value={params[f] as number}
                        onChange={(v) => setParam(f, v as never)}
                      />
                    );
                  })}
              </div>
              {info.fields.includes("closed") && (
                <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={params.closed}
                    onChange={(e) => setParam("closed", e.target.checked)}
                  />
                  Return to the start point
                </label>
              )}

              <div className="mb-2 mt-5 flex items-center justify-between">
                <h3 className="text-sm font-medium text-foreground">3. Position (centre)</h3>
                <button
                  onClick={centerOnRobot}
                  disabled={!robotLive}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40"
                  title={robotLive ? "Centre the pattern on the robot's tool" : "Robot offline"}
                >
                  <Crosshair size={14} /> Use robot position
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {(["x", "y", "z"] as const).map((a) => (
                  <NumberField key={a} label={a.toUpperCase()} unit="mm" step={10} value={params.center[a] * 1000} onChange={(v) => setCenter(a, v)} />
                ))}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground/80">Robot base frame. Z is the height above the robot base.</p>
            </Card>
          ) : (
            <Card title={`New point ${customPoints.length + 1}`}>
              <form
                noValidate // amounts between two steps are fine; the checks below decide
                onSubmit={(e) => {
                  e.preventDefault();
                  addDraft();
                }}
              >
                <div className="grid grid-cols-3 gap-3">
                  {(["x", "y", "z"] as const).map((a) => (
                    <div key={a}>
                      <NumberField
                        label={a === "z" ? "Z height (mm)" : `${a.toUpperCase()} (mm)`}
                        ariaLabel={`New point ${a.toUpperCase()} in millimetres`}
                        step={nudgeStep}
                        value={(draft?.[a] ?? 0) * 1000}
                        invalid={draftHasError}
                        onChange={(v) => setDraftAxis(a, v)}
                      />
                      <div className="mt-1 grid grid-cols-2 gap-1">
                        <NudgeButton label={`${a.toUpperCase()} −${nudgeStep} mm`} onClick={() => nudge(a, -1)}>
                          <Minus size={14} />
                        </NudgeButton>
                        <NudgeButton label={`${a.toUpperCase()} +${nudgeStep} mm`} onClick={() => nudge(a, 1)}>
                          <Plus size={14} />
                        </NudgeButton>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    Step
                    <div className="ml-1 inline-flex rounded-md border border-border p-0.5">
                      {[1, 10, 50].map((st) => (
                        <button
                          type="button"
                          key={st}
                          onClick={() => setNudgeStep(st)}
                          className={`rounded px-2 py-0.5 font-medium ${nudgeStep === st ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
                        >
                          {st} mm
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={draftFromRobot}
                      disabled={!robotLive}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40"
                      title={robotLive ? "Copy the robot tool's position" : "Robot offline"}
                    >
                      <Crosshair size={13} /> Robot position
                    </button>
                    <button
                      type="button"
                      onClick={draftFromLast}
                      disabled={!lastCustom}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40"
                      title="Start again from the last waypoint"
                    >
                      <LocateFixed size={13} /> Last point
                    </button>
                  </div>
                </div>

                <div className="mt-3 min-h-[20px] space-y-1 text-xs">
                  {draftDistance !== null && (
                    <p className="text-muted-foreground">
                      {draftDistance < 0.0005 ? (
                        <span className="text-amber-700">Same position as point {customPoints.length}. Move it before adding</span>
                      ) : (
                        <>
                          {(draftDistance * 1000).toFixed(0)} mm from point {customPoints.length} · ~{(draftDistance / 0.08).toFixed(1)} s move
                        </>
                      )}
                    </p>
                  )}
                  {draftIssues.map((i, k) => (
                    <p key={k} className={`flex gap-1.5 ${i.severity === "error" ? "text-red-700" : "text-amber-700"}`}>
                      {i.severity === "error" ? <CircleX size={14} className="mt-px shrink-0" /> : <TriangleAlert size={14} className="mt-px shrink-0" />}
                      {i.message.replace(/^Points? [\d–, ]+: /, "")}
                    </p>
                  ))}
                </div>

                <Button type="submit" disabled={!draft || draftHasError} className="mt-3 w-full">
                  <Plus /> Add point {customPoints.length + 1}
                </Button>
              </form>

              <div className="mt-4 border-t border-border pt-3">
                <button
                  onClick={addRobotPoint}
                  disabled={!robotLive}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                  title={robotLive ? "Record where the robot's tool is now, including its orientation" : "Robot offline"}
                >
                  <MapPin size={15} /> Quick add: robot&apos;s current position
                </button>
                <p className="mt-1 text-xs text-muted-foreground">
                  Teach-in: jog the robot (URSim <b>Move</b> tab or freedrive), then quick-add. The amber marker in the 3D view shows
                  the new point before you add it.
                </p>
              </div>
            </Card>
          )}

          {mode !== "paint" && <Card title="Tool orientation">
            <div className="space-y-2 text-sm">
              <Radio checked={orientationMode === "down"} onChange={() => setOrientationMode("down")}>
                <b>Pointing down</b> <span className="text-muted-foreground">(recommended)</span>
              </Radio>
              <Radio checked={orientationMode === "robot"} onChange={() => setOrientationMode("robot")} disabled={!robotLive}>
                <b>Same as the robot now</b> {!robotLive && <span className="text-muted-foreground/80">(robot offline)</span>}
              </Radio>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {mode === "pattern" ? "Applied to every point." : "Used for new points; taught points keep the robot's orientation."}
            </p>
          </Card>}
        </div>

        {/* ---------- Right: preview, checks, points ---------- */}
        <div className="space-y-6 xl:col-span-3">
          <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className={mode === "paint" ? "h-[600px]" : "h-[420px]"}>
              <Trajectory3DViewer
                points={points}
                livePoseRef={livePoseRef}
                draftPoint={mode === "custom" ? draft : null}
                draftInvalid={draftHasError}
                invalidIndexes={errorIndexes}
                paint={paint}
                onStrokesChange={(next) => {
                  setDrawn(next);
                  setAuto(null);
                }}
                onPointsChange={mode === "paint" ? undefined : editPointsIn3D}
                onDraftChange={mode === "custom" ? setDraft : undefined}
                footer={
                  errors.length ? (
                    <span className="flex items-center gap-1.5 text-red-700">
                      <CircleX size={14} className="shrink-0" /> {errors[0].message}
                      {errors.length > 1 && ` (+${errors.length - 1} more)`}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <CircleCheck size={14} className="shrink-0" /> {points.length} points · {(analysis.pathLength * 1000).toFixed(0)} mm ·
                      ~{Math.ceil(analysis.durationS)} s · all safe
                    </span>
                  )
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-px border-t bg-border xl:grid-cols-4">
              <Stat icon={<ListOrdered size={16} />} label="Waypoints" value={String(points.length)} />
              <Stat icon={<Ruler size={16} />} label="Path length" value={`${(analysis.pathLength * 1000).toFixed(0)} mm`} />
              <Stat icon={<Timer size={16} />} label="Est. duration" value={points.length ? `~${Math.ceil(analysis.durationS)} s` : "-"} />
              <Stat
                icon={<Crosshair size={16} />}
                label="Robot → start"
                value={analysis.approach !== null ? `${(analysis.approach * 1000).toFixed(0)} mm` : "-"}
              />
            </div>
          </div>

          <Card title="Safety checks">
            {errors.length === 0 && warnings.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700">
                <CircleCheck size={18} /> All points are inside the safe workspace
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {errors.map((e, i) => (
                  <li key={`e${i}`} className="flex gap-2 text-red-700">
                    <CircleX size={17} className="mt-0.5 shrink-0" /> {e.message}
                  </li>
                ))}
                {warnings.map((w, i) => (
                  <li key={`w${i}`} className="flex gap-2 text-amber-700">
                    <TriangleAlert size={17} className="mt-0.5 shrink-0" /> {w.message}
                  </li>
                ))}
              </ul>
            )}
            {mode === "paint" && points.length > 0 && errors.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => setNoPlaceFor(placeInReach() ? null : paintPlan)}>
                  <Crosshair /> Move the part into reach
                </Button>
                {droppable.length > 0 && (
                  <Button type="button" size="sm" variant="outline" onClick={dropBlocked}>
                    Leave out the {droppable.map((f) => faceLabel(part, f).toLowerCase()).join(" and ")}
                  </Button>
                )}
                {noPlaceFor === paintPlan && (
                  <p role="alert" className="w-full text-xs text-destructive">
                    The arm cannot do this job anywhere nearby. Make the part smaller or paint fewer sides.
                  </p>
                )}
              </div>
            )}
            <p className="mt-3 text-[11px] text-muted-foreground/80">
              {mode === "paint" ? "The sides you paint" : "Points"} must be inside the blue reach zone. The tool stays at least {SAFE_LIMITS.minRadius * 1000} mm from the base, at a height of {SAFE_LIMITS.minZ * 1000}–
              {SAFE_LIMITS.maxZ * 1000} mm. Moves run in straight lines at 80 mm/s. Errors block saving; warnings don&apos;t.
            </p>
          </Card>

          <Card
            title={`Waypoints (${points.length})`}
            action={
              mode === "pattern" && points.length > 0 ? (
                <button onClick={switchToCustom} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                  <Pencil size={13} /> Edit these points
                </button>
              ) : undefined
            }
          >
            <WaypointTable points={points} editable={mode === "custom"} onChange={setCustomPoints} errorIndexes={errorIndexes} />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Card({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between">
          {title && <h2 className="font-semibold leading-none tracking-tight">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function TabButton({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 transition ${
        active ? "bg-background text-foreground shadow" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function NudgeButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex items-center justify-center rounded-md border border-border py-1 text-muted-foreground hover:bg-accent active:bg-accent"
    >
      {children}
    </button>
  );
}

function Radio({ checked, onChange, disabled, children }: { checked: boolean; onChange: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <label className={`flex items-center gap-2 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input type="radio" className="h-4 w-4 accent-primary" checked={checked} onChange={onChange} disabled={disabled} />
      <span>{children}</span>
    </label>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 bg-card px-4 py-3">
      <span className="text-muted-foreground/80">{icon}</span>
      <div>
        <div className="whitespace-nowrap text-xs text-muted-foreground">{label}</div>
        <div className="text-sm font-semibold tabular-nums text-foreground">{value}</div>
      </div>
    </div>
  );
}
