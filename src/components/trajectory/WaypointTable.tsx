"use client";
import React from "react";
import { ArrowDown, ArrowUp, Copy, Trash2 } from "lucide-react";
import NumberField from "./NumberField";
import type { Waypoint } from "@/lib/trajectory/patterns";

interface WaypointTableProps {
  points: Waypoint[];
  editable: boolean;
  onChange?: (points: Waypoint[]) => void;
  /** Waypoint indexes that have a safety error. */
  errorIndexes?: Set<number>;
}

const AXES = ["x", "y", "z"] as const;

/** Waypoints shown in millimetres; stored in metres. */
export default function WaypointTable({ points, editable, onChange, errorIndexes }: WaypointTableProps) {
  const update = (next: Waypoint[]) => onChange?.(next);

  const setAxis = (i: number, axis: (typeof AXES)[number], mm: number) =>
    update(points.map((p, k) => (k === i ? { ...p, [axis]: Math.round(mm * 10) / 10000 } : p)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= points.length) return;
    const next = [...points];
    [next[i], next[j]] = [next[j], next[i]];
    update(next);
  };
  const duplicate = (i: number) => update([...points.slice(0, i + 1), { ...points[i] }, ...points.slice(i + 1)]);
  const remove = (i: number) => update(points.filter((_, k) => k !== i));

  if (points.length === 0) {
    return <p className="text-sm text-muted-foreground italic py-6 text-center">No waypoints yet</p>;
  }

  return (
    <div className="max-h-80 overflow-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted/50 text-xs text-muted-foreground z-10">
          <tr>
            <th className="px-2 py-2 text-left w-10">#</th>
            {AXES.map((a) => (
              <th key={a} className="px-2 py-2 text-left">
                {a.toUpperCase()} <span className="font-normal text-muted-foreground/80">mm</span>
              </th>
            ))}
            {editable && <th className="px-2 py-2 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {points.map((p, i) => {
            const bad = errorIndexes?.has(i);
            return (
              <tr key={i} className={`border-t border-border ${bad ? "bg-red-50" : i % 2 ? "bg-muted/30" : ""}`}>
                <td className="px-2 py-1">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      i === 0
                        ? "bg-red-100 text-red-700"
                        : i === points.length - 1
                        ? "bg-green-100 text-green-700"
                        : "bg-muted text-muted-foreground"
                    }`}
                    title={i === 0 ? "Start" : i === points.length - 1 ? "End" : undefined}
                  >
                    {i + 1}
                  </span>
                </td>
                {AXES.map((a) => (
                  <td key={a} className="px-2 py-1 tabular-nums">
                    {editable ? (
                      <NumberField
                        compact
                        ariaLabel={`Point ${i + 1} ${a.toUpperCase()} in millimetres`}
                        value={p[a] * 1000}
                        step={5}
                        invalid={bad}
                        onChange={(v) => setAxis(i, a, v)}
                      />
                    ) : (
                      (p[a] * 1000).toFixed(1)
                    )}
                  </td>
                ))}
                {editable && (
                  <td className="px-2 py-1">
                    <div className="flex justify-end gap-0.5 text-muted-foreground">
                      <IconButton label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                        <ArrowUp size={15} />
                      </IconButton>
                      <IconButton label="Move down" onClick={() => move(i, 1)} disabled={i === points.length - 1}>
                        <ArrowDown size={15} />
                      </IconButton>
                      <IconButton label="Duplicate" onClick={() => duplicate(i)}>
                        <Copy size={15} />
                      </IconButton>
                      <IconButton label="Delete" onClick={() => remove(i)} danger>
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`rounded p-1.5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
        danger ? "hover:bg-red-50 hover:text-red-600" : "hover:bg-accent hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}
