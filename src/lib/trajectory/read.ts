import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import { PARTS } from "@/lib/paint/parts";

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const numbers = (o: unknown, keys: string[]) => typeof o === "object" && o !== null && keys.every((k) => isNumber((o as Record<string, unknown>)[k]));

/** The backend saves only paint jobs that are complete, but older rows never had that check. */
function isPaintJob(p: unknown): boolean {
  const { part, gun, strokes, spray } = (p ?? {}) as Record<string, unknown>;
  return (
    numbers(part, ["size", "x", "y", "z", "rotation"]) &&
    PARTS.some((k) => k.kind === (part as { kind?: unknown }).kind) &&
    numbers(gun, ["standoff", "fan", "flow", "target"]) &&
    /^#[0-9a-f]{6}$/i.test(String((gun as { color?: unknown }).color)) &&
    Array.isArray(strokes) &&
    strokes.every((s) => Array.isArray(s) && s.every((q) => Array.isArray(q) && q.length >= 2 && q.every(isNumber))) &&
    Array.isArray(spray)
  );
}

/** Marks a trajectory of which something cannot be read, instead of letting the page crash on it. It must not run. */
export function readTrajectory(t: Trajectory): Trajectory {
  const configuration = (Array.isArray(t.configuration) ? t.configuration : []).filter((p) => numbers(p, ["x", "y", "z", "roll", "pitch", "yaw"]));
  const damaged = configuration.length !== (t.configuration as unknown[] | null)?.length || (!!t.paint && !isPaintJob(t.paint));
  return damaged ? { ...t, configuration, paint: null, damaged } : t;
}
