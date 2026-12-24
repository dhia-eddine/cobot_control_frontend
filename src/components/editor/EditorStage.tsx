"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDownUp, ChevronLeft, ChevronRight, CircleDashed, Eraser, Hand, Move, PenLine, Plus, Trash2, Undo2, Waypoints, X } from "lucide-react";
import { Boundary } from "@/components/feedback/Boundary";
import type { Insets } from "@/components/stage/engine";
import type { Editable, Vec } from "@/components/stage/pointer";
import type { StageHandle, StageHud, View } from "@/components/stage/Stage";
import NumberField from "@/components/trajectory/NumberField";
import type { PaintTool } from "@/components/trajectory/PaintOverlay";
import { useIsDark } from "@/hooks/use-media";
import type { Waypoint } from "@/lib/trajectory/patterns";
import { TOOL_DOWN } from "@/lib/trajectory/patterns";
import { cn } from "@/lib/utils";
import type { Work } from "./useWork";

const Stage = dynamic(() => import("@/components/stage/Stage"), { ssr: false });

const PAINT_TOOLS: { id: PaintTool; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "draw", label: "Draw", hint: "Drag over the part. Shift draws a straight line, beside the part you turn the view.", icon: <PenLine /> },
  { id: "points", label: "Points", hint: "Click point after point on the part. Enter ends the line.", icon: <Waypoints /> },
  { id: "erase", label: "Erase", hint: "Click a line to remove it.", icon: <Eraser /> },
  { id: "view", label: "Turn", hint: "Drag to turn the view.", icon: <Hand /> },
];
const VIEWS: { id: View; label: string }[] = [
  { id: "wide", label: "Whole arm" },
  { id: "close", label: "Close up" },
  { id: "front", label: "Front" },
  { id: "side", label: "Side" },
  { id: "top", label: "Top" },
];
const BAR = "flex max-w-full items-center gap-0.5 overflow-x-auto p-1 [scrollbar-width:none]";
const KEY = "flex h-10 shrink-0 items-center gap-1.5 rounded-[3px] px-3 text-sm font-semibold outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white disabled:opacity-35 disabled:hover:bg-transparent [&_svg]:size-4";
const ON = "bg-white text-stage hover:bg-white";

/** The picture in the editor, and everything that is done in it with the pointer. */
export default function EditorStage({ work, stage, insets, onHud, className }: { work: Work; stage: React.RefObject<StageHandle | null>; insets: Insets; onHud: (h: StageHud) => void; className?: string }) {
  const { mode, points, draft, draftBad, setDraft, paint, strokes, editStrokes, editPoints, remember, undo, canUndo, errorIndexes } = work;
  const dark = useIsDark();
  const [view, setView] = useState<View>("wide");
  const [shot, setShot] = useState(0);
  // To draw on a part one has to be near it
  useEffect(() => setView(mode === "paint" ? "close" : "wide"), [mode]);
  const [reach, setReach] = useState(true);
  const [tool, setTool] = useState<PaintTool>("draw");
  const [picked, setPicked] = useState<number | null>(null);
  const [heightMode, setHeightMode] = useState(false);
  const [snapMm, setSnapMm] = useState(5);
  const [label, setLabel] = useState<{ p: Vec; x: number; y: number } | null>(null);
  const selected = mode !== "paint" && picked !== null && picked < points.length ? picked : null;

  const insert = (at: Vec, after: number | null) => {
    const like = after !== null ? points[after] : points[points.length - 1];
    const turn = like ? { roll: like.roll, pitch: like.pitch, yaw: like.yaw } : { roll: TOOL_DOWN.rx, pitch: TOOL_DOWN.ry, yaw: TOOL_DOWN.rz };
    const index = after !== null ? after + 1 : points.length;
    remember("insert");
    editPoints([...points.slice(0, index), { x: round(at.x), y: round(at.y), z: round(at.z), ...turn }, ...points.slice(index)]);
    setPicked(index);
  };
  const remove = (i: number) => {
    remember("remove");
    editPoints(points.filter((_, k) => k !== i));
    setPicked(points.length > 1 ? Math.min(i, points.length - 2) : null);
  };
  const setPoint = (i: number, change: Partial<Waypoint>) => {
    remember("type");
    editPoints(points.map((p, k) => (k === i ? { ...p, ...change } : p)));
  };

  const editable: Editable = {
    points,
    draft: mode === "custom" ? draft : null,
    selected,
    heightMode,
    snapMm,
    onPoints: mode === "paint" ? undefined : editPoints,
    onDraft: mode === "custom" ? setDraft : undefined,
    onSelect: setPicked,
    onInsert: insert,
    onGrab: () => remember("drag"),
    onLabel: setLabel,
    strokes: mode === "paint" ? strokes : null,
    tool,
    onStrokes: editStrokes,
  };
  const latest = useRef({ editable, remove, undo });
  useEffect(() => {
    latest.current = { editable, remove, undo };
  });
  const read = useCallback(() => latest.current.editable, []);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName) || document.querySelector("[role=dialog],[role=alertdialog]")) return;
      const { editable, remove, undo } = latest.current;
      if (e.key === "Enter" || e.key === "Escape") stage.current?.endLine();
      if (e.key === "Escape") setPicked(null);
      if ((e.key === "Delete" || e.key === "Backspace") && editable.selected !== null) {
        e.preventDefault();
        remove(editable.selected);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [stage]);

  const point = selected !== null ? points[selected] : null;
  return (
    <div className={cn("text-room-ink", className)}>
      <Boundary>
        <Stage
          ref={stage}
          points={points}
          paint={paint}
          livePoseRef={work.livePoseRef}
          follow="job"
          room={`editor-${dark}`}
          insets={insets}
          view={view}
          shot={shot}
          reach={reach}
          grid
          invalid={errorIndexes}
          selected={selected}
          draft={mode === "custom" ? draft : null}
          draftInvalid={draftBad}
          edit={read}
          onHud={onHud}
          className="absolute inset-0"
        />
      </Boundary>

      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-col items-start gap-2 xl:top-4 [&>*]:pointer-events-auto" style={{ marginLeft: insets.left, marginRight: insets.right }}>
        {mode === "paint" ? (
          <Bar hint={PAINT_TOOLS.find((t) => t.id === tool)!.hint}>
            <div role="toolbar" aria-label="Paint tools" className={BAR}>
              {PAINT_TOOLS.map((t) => (
                <button key={t.id} type="button" aria-pressed={tool === t.id} title={t.hint} onClick={() => { stage.current?.endLine(); setTool(t.id); }} className={cn(KEY, tool === t.id && ON)}>
                  {t.icon} {t.label}
                </button>
              ))}
              <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/25" />
              <UndoKey undo={undo} can={canUndo} />
              <button type="button" className={KEY} onClick={() => editStrokes([])} disabled={!strokes.length} aria-label="Remove all lines" title="Remove all lines"><Trash2 /></button>
            </div>
          </Bar>
        ) : (
          <Bar hint="Drag a point to move it. Double-click for a new one.">
            <div role="toolbar" aria-label="Points" className={BAR}>
              <button type="button" aria-pressed={!heightMode} onClick={() => setHeightMode(false)} className={cn(KEY, !heightMode && ON)}><Move /> Across</button>
              <button type="button" aria-pressed={heightMode} onClick={() => setHeightMode(true)} title="Or hold Shift while dragging" className={cn(KEY, heightMode && ON)}><ArrowDownUp /> Up and down</button>
              <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/25" />
              <button type="button" onClick={() => setSnapMm((s) => ({ 1: 5, 5: 10, 10: 1 })[s] ?? 5)} title="Dragged points move in steps of this size" className={cn(KEY, "tabular-nums")}>Steps of {snapMm} mm</button>
              <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/25" />
              <UndoKey undo={undo} can={canUndo} />
            </div>
          </Bar>
        )}
      </div>

      {point && selected !== null && (
        <div className="absolute bottom-14 left-3 z-10 w-72 rounded-[4px] bg-card p-4 text-card-foreground max-sm:right-3 max-sm:w-auto xl:bottom-auto xl:left-auto xl:top-36" style={{ marginLeft: insets.left, left: 12 }}>
          <div className="mb-3 flex items-center gap-1">
            <Step label="Previous point" disabled={selected === 0} onClick={() => setPicked(selected - 1)}><ChevronLeft /></Step>
            <p className="flex-1 text-center font-bold tabular-nums">
              Point {selected + 1} <span className="font-normal text-muted-foreground">of {points.length}</span>
            </p>
            <Step label="Next point" disabled={selected === points.length - 1} onClick={() => setPicked(selected + 1)}><ChevronRight /></Step>
            <Step label="Close" onClick={() => setPicked(null)}><X /></Step>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(["x", "y", "z"] as const).map((a) => (
              <NumberField key={a} compact label={a === "z" ? "Height" : a.toUpperCase()} ariaLabel={`Point ${selected + 1} ${a.toUpperCase()} in millimetres`} step={snapMm} invalid={errorIndexes.has(selected)} value={point[a] * 1000} onChange={(mm) => setPoint(selected, { [a]: Math.round(mm * 10) / 1e4 })} />
            ))}
          </div>
          {errorIndexes.has(selected) && <p className="mt-2 text-sm font-semibold text-destructive">The arm cannot go here. See the checks.</p>}
          <div className="mt-3 flex justify-between gap-2">
            <button type="button" onClick={() => insert({ x: point.x - 0.05, y: point.y, z: point.z }, selected)} className="flex h-10 items-center gap-1.5 rounded-[4px] px-2 text-sm font-semibold outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"><Plus className="size-4" /> Insert after it</button>
            <button type="button" onClick={() => remove(selected)} className="flex h-10 items-center gap-1.5 rounded-[4px] px-2 text-sm font-semibold text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring"><Trash2 className="size-4" /> Delete</button>
          </div>
        </div>
      )}

      <div role="group" aria-label="View" className="absolute inset-x-1 bottom-1 flex overflow-x-auto [scrollbar-width:none]" style={{ marginLeft: insets.left, marginRight: insets.right, marginBottom: Math.max(0, insets.bottom - 48) }}>
        {VIEWS.map((v) => (
          <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => { setView(v.id); setShot((n) => n + 1); }} className={cn(VIEW, view === v.id && "underline decoration-2 underline-offset-[6px]")}>{v.label}</button>
        ))}
        <button type="button" aria-pressed={reach} onClick={() => setReach((r) => !r)} title={mode === "paint" ? "The space where the drawn sides can be painted" : "The space the arm reaches with the tool turned like this"} className={cn(VIEW, reach && "underline decoration-2 underline-offset-[6px]")}><CircleDashed /> Reach</button>
      </div>

      {label && (
        <p className="pointer-events-none absolute z-20 whitespace-nowrap rounded-[3px] bg-stage px-2 py-1 text-sm font-bold tabular-nums text-stage-foreground" style={{ left: label.x + 16, top: label.y + 16 }}>
          X {(label.p.x * 1000).toFixed(0)}, Y {(label.p.y * 1000).toFixed(0)}, height {(label.p.z * 1000).toFixed(0)} mm
        </p>
      )}
    </div>
  );
}

const VIEW = "flex h-10 shrink-0 items-center gap-1.5 rounded-[4px] px-2.5 text-sm font-semibold outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-room-ink [&_svg]:size-4";
const round = (v: number) => Math.round(v * 1e4) / 1e4; // 0.1 mm

const Bar = ({ hint, children }: { hint: string; children: React.ReactNode }) => (
  <div className="w-fit max-w-full rounded-[4px] bg-stage text-stage-foreground">
    {children}
    <p className="w-0 min-w-full px-3 pb-2 text-sm text-stage-muted max-sm:hidden">{hint}</p>
  </div>
);

const UndoKey = ({ undo, can }: { undo: () => void; can: boolean }) => (
  <button type="button" className={KEY} onClick={undo} disabled={!can} title="Ctrl+Z">
    <Undo2 /> Undo
  </button>
);

function Step({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex size-9 items-center justify-center rounded-[4px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 [&_svg]:size-4">
      {children}
    </button>
  );
}
