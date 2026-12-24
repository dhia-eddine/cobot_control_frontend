"use client";
import React from "react";
import { ArrowDown, ArrowUp, Copy, MoreHorizontal, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
    return <p className="py-6 text-center text-sm text-muted-foreground">No waypoints yet</p>;
  }

  return (
    <div className="max-h-80 overflow-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-muted text-xs text-muted-foreground z-10">
          <tr>
            <th className="px-2 py-2 text-left w-10">#</th>
            {AXES.map((a) => (
              <th key={a} className="px-2 py-2 text-left">
                {a.toUpperCase()} <span className="font-normal">mm</span>
              </th>
            ))}
            {editable && <th className="w-10"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {points.map((p, i) => {
            const bad = errorIndexes?.has(i);
            return (
              <tr key={i} className={`border-t border-border ${bad ? "bg-destructive/10" : ""}`}>
                <td className="px-2 py-1">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                      i === 0 || i === points.length - 1 ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                    }`}
                    title={i === 0 ? "Start" : i === points.length - 1 ? "End" : undefined}
                  >
                    {i + 1}
                  </span>
                </td>
                {AXES.map((a) => (
                  <td key={a} className={editable ? "px-1 py-1" : "px-2 py-1 tabular-nums"}>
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
                  <td className="py-1 pr-1">
                    <DropdownMenu>
                      <DropdownMenuTrigger aria-label={`More for point ${i + 1}`} className="flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                        <MoreHorizontal className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => move(i, -1)} disabled={i === 0}>
                          <ArrowUp /> Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => move(i, 1)} disabled={i === points.length - 1}>
                          <ArrowDown /> Move down
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => duplicate(i)}>
                          <Copy /> Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => remove(i)}>
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
