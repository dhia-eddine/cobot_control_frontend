"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Signal } from "@/lib/robot-state";
import { cn } from "@/lib/utils";

interface RoomContext {
  /** State of the robot whose page this is; null on pages about something else. */
  signal: Signal | null;
  setSignal: (s: Signal | null) => void;
  /** Where a page can put its own tabs or title into the top bar. */
  slot: HTMLElement | null;
  setSlot: (el: HTMLElement | null) => void;
}
const Context = createContext<RoomContext>({ signal: null, setSignal: () => undefined, slot: null, setSlot: () => undefined });
export const useRoom = () => useContext(Context);

/** Gives the page around it, top bar included, the colour of this state for as long as the caller is there. */
export function useRoomSignal(signal: Signal) {
  const { setSignal } = useRoom();
  useEffect(() => setSignal(signal), [signal, setSignal]);
  useEffect(() => () => setSignal(null), [setSignal]);
}

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const [signal, setSignal] = useState<Signal | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const value = useMemo(() => ({ signal, setSignal, slot, setSlot }), [signal, slot]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * The wall of a room. A new state floods it from the foot of the robot, except a stop, which is there at once.
 * `from`: where the robot stands, in per cent of the wall.
 */
export function Wall({ signal, from = [50, 72], className }: { signal: Signal; from?: [number, number]; className?: string }) {
  const [behind, setBehind] = useState(signal);
  const last = useRef(signal);
  useEffect(() => {
    if (last.current === signal) return;
    const before = last.current;
    last.current = signal;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (signal === "stop" || calm) return setBehind(signal);
    setBehind(before);
    const id = setTimeout(() => setBehind(signal), 760);
    return () => clearTimeout(id);
  }, [signal]);
  const wall = (s: Signal, flood: boolean) => (
    <div
      key={s}
      data-room={s}
      className={cn("room-wall absolute inset-0", s === "off" && "hatched-room", flood && "flood")}
      style={flood ? ({ "--flood-x": `${from[0]}%`, "--flood-y": `${from[1]}%` } as React.CSSProperties) : undefined}
    />
  );
  return (
    <div aria-hidden className={cn("absolute inset-0 overflow-hidden", className)}>
      {behind !== signal && signal !== "stop" && wall(behind, false)}
      {wall(signal, behind !== signal && signal !== "stop")}
    </div>
  );
}
