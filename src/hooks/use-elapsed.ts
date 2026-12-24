"use client";
import { useEffect, useState } from "react";

/** Seconds since `from` (ms), counting while `running`. */
export function useElapsed(from: number | null, running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (from === null || !running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [from, running]);
  return from === null ? 0 : Math.max(0, (now - from) / 1000);
}

/** 65 -> "1:05", 3725 -> "1:02:05" */
export function clock(seconds: number) {
  const s = Math.floor(seconds);
  const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), String(s % 60).padStart(2, "0")];
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}
