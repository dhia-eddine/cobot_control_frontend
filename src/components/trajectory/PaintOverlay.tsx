"use client";
import React from "react";
import { Eraser, Hand, Pause, PenLine, Play, RotateCcw, Trash2, Undo2, Waypoints } from "lucide-react";
import type { PaintHud } from "../robot/paintScene";
import { faceLabel, type PartConfig } from "@/lib/paint/parts";

export type PaintTool = "view" | "draw" | "points" | "erase";

const TOOLS: { id: PaintTool; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "view", label: "View", hint: "Drag to turn the camera", icon: <Hand size={15} /> },
  { id: "draw", label: "Draw", hint: "Drag over any side of the part. Hold Shift for a straight line. Drag beside it to turn the view", icon: <PenLine size={15} /> },
  { id: "points", label: "Points", hint: "Click points on any side of the part. Press Enter to finish the line", icon: <Waypoints size={15} /> },
  { id: "erase", label: "Erase", hint: "Click a line to remove it", icon: <Eraser size={15} /> },
];

const PANEL = "rounded-xl border border-gray-200 bg-white/90 shadow-sm backdrop-blur";

export function PaintToolbar({ tool, onTool, canUndo, onUndo, canClear, onClear }: {
  tool: PaintTool;
  onTool: (t: PaintTool) => void;
  canUndo: boolean;
  onUndo: () => void;
  canClear: boolean;
  onClear: () => void;
}) {
  const icon = "inline-flex size-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-35";
  return (
    <div className="absolute left-2.5 top-11 z-10 flex max-w-[calc(100%-1.25rem)] flex-col items-start gap-1.5">
      <div className={`flex items-center gap-0.5 p-1 ${PANEL}`} role="toolbar" aria-label="Paint tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            title={t.hint}
            aria-label={t.label}
            aria-pressed={tool === t.id}
            onClick={() => onTool(t.id)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
              tool === t.id ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            {t.icon}
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-gray-200" />
        <button type="button" className={icon} onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Undo2 size={15} />
        </button>
        <button type="button" className={icon} onClick={onClear} disabled={!canClear} title="Remove all lines" aria-label="Remove all lines">
          <Trash2 size={15} />
        </button>
      </div>
      <span className="hidden rounded-md bg-white/80 px-2 sm:block py-0.5 text-[11px] text-gray-500">{TOOLS.find((t) => t.id === tool)!.hint}</span>
    </div>
  );
}

export function PaintPlayer({ hud, ready, speed, onPlay, onPause, onReset, onSpeed }: {
  hud: PaintHud;
  ready: boolean;
  speed: number;
  onPlay: () => void;
  onPause: () => void;
  onReset: () => void;
  onSpeed: (s: number) => void;
}) {
  const running = hud.state === "playing" || hud.state === "approach";
  return (
    <div className={`absolute bottom-3 left-1/2 z-10 flex w-[min(26rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-2.5 px-2.5 py-2 ${PANEL}`}>
      <button
        type="button"
        onClick={running ? onPause : onPlay}
        disabled={!ready || hud.state === "approach"}
        aria-label={running ? "Pause simulation" : "Play simulation"}
        title={ready ? "Simulate the job. The real robot does not move" : "Draw on the part first"}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white shadow-sm transition-colors hover:bg-teal-700 disabled:opacity-40"
      >
        {running ? <Pause size={17} /> : <Play size={17} className="translate-x-px" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex justify-between text-[11px] font-medium text-gray-600">
          <span>
            {{ idle: ready ? "Simulate painting" : "Draw on the part to start", approach: "Moving to the start…", playing: "Simulating", paused: "Paused", done: "Finished" }[hud.state]}
          </span>
          <span className="tabular-nums">{Math.round(hud.progress * 100)}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-gray-200">
          <div className="h-full origin-left rounded-full bg-teal-600" style={{ width: `${hud.progress * 100}%` }} />
        </div>
      </div>
      <button
        type="button"
        onClick={onReset}
        disabled={hud.state === "idle"}
        aria-label="Clean the part and reset"
        title="Clean the part and reset"
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-35"
      >
        <RotateCcw size={15} />
      </button>
      <button
        type="button"
        onClick={() => onSpeed(speed >= 8 ? 1 : speed * 2)}
        title="Simulation speed"
        aria-label={`Simulation speed ${speed} times`}
        className="h-8 w-10 shrink-0 rounded-lg text-xs font-semibold tabular-nums text-gray-700 hover:bg-gray-100"
      >
        {speed}×
      </button>
    </div>
  );
}

export function PaintReadout({ hud, part, target, color }: { hud: PaintHud; part: PartConfig; target: number; color: string }) {
  const rows: [string, string][] = [
    ...hud.faces.map((f): [string, string] => [faceLabel(part, f.face), `${Math.round(f.coverage * 100)}%`]),
    ["On the part", `${hud.onPartMl.toFixed(1)} mL`],
    ["Avg. film", `${hud.thickness.toFixed(0)} / ${target} µm`],
    ["Gun on", `${hud.sprayS.toFixed(1)} s`],
  ];
  return (
    <div className={`pointer-events-none absolute right-2.5 top-28 z-10 w-28 p-2 sm:top-14 sm:w-40 sm:p-3 ${PANEL}`}>
      <div className="flex items-center justify-between text-[11px] font-medium text-gray-500">
        Glue used
        <span
          className="size-2.5 rounded-full border transition-colors"
          style={{ background: hud.spraying ? color : "transparent", borderColor: hud.spraying ? color : "#cbd5e1" }}
        />
      </div>
      <div className="text-xl font-semibold tabular-nums text-gray-900">
        {hud.usedMl.toFixed(1)} <span className="text-xs font-medium text-gray-500">mL</span>
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-gray-500">
        Coverage <b className="tabular-nums text-gray-800">{Math.round(hud.coverage * 100)}%</b>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200">
        <div className="h-full rounded-full" style={{ width: `${hud.coverage * 100}%`, background: color }} />
      </div>
      <dl className="mt-2 hidden space-y-0.5 sm:block text-[11px] text-gray-500">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between">
            <dt>{k}</dt>
            <dd className="font-medium tabular-nums text-gray-700">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
