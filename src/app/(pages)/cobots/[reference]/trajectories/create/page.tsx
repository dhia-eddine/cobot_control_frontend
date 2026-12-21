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
  Square,
  Timer,
  Tornado,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";
import { API_CONFIG } from "@/configs";
import { useCobotSocket } from "@/hooks/useCobotSocket";
import NumberField from "@/components/trajectory/NumberField";
import WaypointTable from "@/components/trajectory/WaypointTable";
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
import { analyzeTrajectory, SAFE_LIMITS } from "@/lib/trajectory/safety";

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

type Mode = "pattern" | "custom";
type OrientationMode = "down" | "robot";

export default function CreateTrajectory() {
  const router = useRouter();
  const cobotReference = useParams().reference as string;

  const [name, setName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [mode, setMode] = useState<Mode>("pattern");
  const [kind, setKind] = useState<PatternKind>("circle");
  const [params, setParams] = useState<PatternParams>(DEFAULT_PARAMS);
  const [orientationMode, setOrientationMode] = useState<OrientationMode>("down");
  const [customPoints, setCustomPoints] = useState<Waypoint[]>([]);
  // Point being edited before it is added (metres, base frame); previewed in 3D
  const [draft, setDraft] = useState<Vec3 | null>(null);
  const [nudgeStep, setNudgeStep] = useState(10); // mm
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  const points = mode === "pattern" ? patternPoints : customPoints;

  useEffect(() => {
    if (!nameEdited && mode === "pattern") setName(suggestName(kind, params));
  }, [kind, params, mode, nameEdited]);

  const analysis = useMemo(() => analyzeTrajectory(points, robotTcp, robotQ), [points, robotTcp, robotQ]);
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

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories/create`,
        { name: name.trim(), configuration: points },
        { headers: { Authorization: `Bearer ${localStorage.getItem("access_token")}` } }
      );
      router.push(`/cobots/${cobotReference}`);
    } catch (err) {
      console.error("Error saving trajectory:", err);
      setError("Could not save the trajectory. Check that the backend is running and try again.");
      setSaving(false);
    }
  };

  const info = PATTERNS.find((p) => p.kind === kind)!;

  return (
    <main className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href={`/cobots/${cobotReference}`}
            className="rounded-lg border border-gray-200 bg-white p-2 text-gray-600 hover:bg-gray-50"
            aria-label="Back to cobot"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-800">New trajectory</h1>
            <p className="text-sm text-gray-500">
              {cobotReference} ·{" "}
              <span className={robotLive ? "text-emerald-600" : "text-gray-400"}>
                {robotLive ? "robot connected" : "robot offline - preview only"}
              </span>
            </p>
          </div>
        </div>
        <button
          onClick={save}
          disabled={!canSave}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 font-medium text-white shadow-sm hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-gray-300"
          title={errors.length ? "Fix the errors before saving" : undefined}
        >
          <Save size={18} />
          {saving ? "Saving…" : "Save trajectory"}
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* ---------- Left: build ---------- */}
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">Name</span>
              <input
                className="w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:ring-2 focus:ring-teal-500/40"
                value={name}
                placeholder="e.g. Spray panel A"
                onChange={(e) => {
                  setName(e.target.value);
                  setNameEdited(true);
                }}
              />
            </label>

            <div className="mt-4 grid grid-cols-2 rounded-lg bg-gray-100 p-1 text-sm font-medium" role="tablist">
              <TabButton active={mode === "pattern"} onClick={() => setMode("pattern")} icon={<WandSparkles size={16} />}>
                From a pattern
              </TabButton>
              <TabButton active={mode === "custom"} onClick={() => setMode("custom")} icon={<Pencil size={16} />}>
                Custom points
              </TabButton>
            </div>
          </Card>

          {mode === "pattern" ? (
            <Card title="1. Choose a shape">
              <div className="grid grid-cols-3 gap-2">
                {PATTERNS.map((p) => (
                  <button
                    key={p.kind}
                    onClick={() => setKind(p.kind)}
                    className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-xs font-medium transition ${
                      kind === p.kind
                        ? "border-teal-500 bg-teal-50 text-teal-700 ring-1 ring-teal-500"
                        : "border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    {PATTERN_ICONS[p.kind]}
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500">{info.description}</p>

              <h3 className="mb-2 mt-5 text-sm font-semibold text-gray-700">2. Size</h3>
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
                <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-teal-600"
                    checked={params.closed}
                    onChange={(e) => setParam("closed", e.target.checked)}
                  />
                  Return to the start point
                </label>
              )}

              <div className="mb-2 mt-5 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-gray-700">3. Position (centre)</h3>
                <button
                  onClick={centerOnRobot}
                  disabled={!robotLive}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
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
              <p className="mt-1 text-[11px] text-gray-400">Robot base frame. Z is the height above the robot base.</p>
            </Card>
          ) : (
            <Card title={`New point ${customPoints.length + 1}`}>
              <form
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
                  <div className="flex items-center gap-1 text-xs text-gray-500">
                    Step
                    <div className="ml-1 inline-flex rounded-md border border-gray-200 p-0.5">
                      {[1, 10, 50].map((st) => (
                        <button
                          type="button"
                          key={st}
                          onClick={() => setNudgeStep(st)}
                          className={`rounded px-2 py-0.5 font-medium ${nudgeStep === st ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-100"}`}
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
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                      title={robotLive ? "Copy the robot tool's position" : "Robot offline"}
                    >
                      <Crosshair size={13} /> Robot position
                    </button>
                    <button
                      type="button"
                      onClick={draftFromLast}
                      disabled={!lastCustom}
                      className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                      title="Start again from the last waypoint"
                    >
                      <LocateFixed size={13} /> Last point
                    </button>
                  </div>
                </div>

                <div className="mt-3 min-h-[20px] space-y-1 text-xs">
                  {draftDistance !== null && (
                    <p className="text-gray-500">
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

                <button
                  type="submit"
                  disabled={!draft || draftHasError}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-gray-300"
                >
                  <Plus size={16} /> Add point {customPoints.length + 1}
                </button>
              </form>

              <div className="mt-4 border-t border-gray-100 pt-3">
                <button
                  onClick={addRobotPoint}
                  disabled={!robotLive}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline disabled:text-gray-400 disabled:no-underline"
                  title={robotLive ? "Record where the robot's tool is now, including its orientation" : "Robot offline"}
                >
                  <MapPin size={15} /> Quick add: robot&apos;s current position
                </button>
                <p className="mt-1 text-xs text-gray-500">
                  Teach-in: jog the robot (URSim <b>Move</b> tab or freedrive), then quick-add. The amber marker in the 3D view shows
                  the new point before you add it.
                </p>
              </div>
            </Card>
          )}

          <Card title="Tool orientation">
            <div className="space-y-2 text-sm">
              <Radio checked={orientationMode === "down"} onChange={() => setOrientationMode("down")}>
                <b>Pointing down</b> <span className="text-gray-500">(recommended)</span>
              </Radio>
              <Radio checked={orientationMode === "robot"} onChange={() => setOrientationMode("robot")} disabled={!robotLive}>
                <b>Same as the robot now</b> {!robotLive && <span className="text-gray-400">(robot offline)</span>}
              </Radio>
            </div>
            <p className="mt-2 text-xs text-gray-500">
              {mode === "pattern" ? "Applied to every point." : "Used for new points; taught points keep the robot's orientation."}
            </p>
          </Card>
        </div>

        {/* ---------- Right: preview, checks, points ---------- */}
        <div className="space-y-6 xl:col-span-3">
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="h-[420px]">
              <Trajectory3DViewer
                points={points}
                livePoseRef={livePoseRef}
                draftPoint={mode === "custom" ? draft : null}
                draftInvalid={draftHasError}
                invalidIndexes={errorIndexes}
                onPointsChange={editPointsIn3D}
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
            <div className="grid grid-cols-2 gap-px border-t border-gray-100 bg-gray-100 xl:grid-cols-4">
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
            <p className="mt-3 text-[11px] text-gray-400">
              Safe workspace: {SAFE_LIMITS.minRadius * 1000}–{SAFE_LIMITS.maxRadius * 1000} mm from the base, height{" "}
              {SAFE_LIMITS.minZ * 1000}–{SAFE_LIMITS.maxZ * 1000} mm. Moves run in straight lines at 80 mm/s. Errors block
              saving; warnings don&apos;t.
            </p>
          </Card>

          <Card
            title={`Waypoints (${points.length})`}
            action={
              mode === "pattern" && points.length > 0 ? (
                <button onClick={switchToCustom} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
                  <Pencil size={13} /> Edit these points
                </button>
              ) : undefined
            }
          >
            <WaypointTable points={points} editable={mode === "custom"} onChange={setCustomPoints} errorIndexes={errorIndexes} />
          </Card>
        </div>
      </div>
    </main>
  );
}

function Card({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between">
          {title && <h2 className="text-sm font-semibold text-gray-800">{title}</h2>}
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
        active ? "bg-white text-teal-700 shadow-sm" : "text-gray-500 hover:text-gray-700"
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
      className="flex items-center justify-center rounded-md border border-gray-200 py-1 text-gray-600 hover:bg-gray-50 active:bg-gray-100"
    >
      {children}
    </button>
  );
}

function Radio({ checked, onChange, disabled, children }: { checked: boolean; onChange: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <label className={`flex items-center gap-2 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input type="radio" className="h-4 w-4 accent-teal-600" checked={checked} onChange={onChange} disabled={disabled} />
      <span>{children}</span>
    </label>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 bg-white px-4 py-3">
      <span className="text-gray-400">{icon}</span>
      <div>
        <div className="whitespace-nowrap text-[11px] uppercase tracking-wide text-gray-400">{label}</div>
        <div className="text-sm font-semibold tabular-nums text-gray-800">{value}</div>
      </div>
    </div>
  );
}
