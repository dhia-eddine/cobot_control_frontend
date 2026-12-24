"use client";
import { useEffect, useRef, useState } from "react";

interface Saved<T> {
  at: number;
  value: T;
}
const MAX_AGE = 14 * 24 * 3600 * 1000;

/**
 * Keeps unfinished work in this browser, so that leaving the page, an expired session or a crash does not lose it.
 * `found` is what was left behind last time; the caller asks before using it.
 */
export function useDraft<T>(key: string, value: T, changed: boolean) {
  const [found, setFound] = useState<Saved<T> | null>(null);
  const [ready, setReady] = useState(false); // not before the old draft was read
  const text = JSON.stringify(value);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Saved<T> | null;
      if (saved && Date.now() - saved.at < MAX_AGE) setFound(saved);
    } catch {
      // unreadable: as if there was none
    }
    setReady(true);
  }, [key]);

  const done = useRef(false);
  useEffect(() => {
    if (!ready || !changed) return;
    const id = setTimeout(() => {
      if (done.current) return;
      try {
        localStorage.setItem(key, `{"at":${Date.now()},"value":${text}}`);
      } catch {
        // full or blocked: there is just no draft
      }
    }, 500);
    return () => clearTimeout(id);
  }, [key, text, changed, ready]);

  return {
    found,
    /** The old draft is in use now. */
    settle: () => setFound(null),
    discard: () => {
      localStorage.removeItem(key);
      setFound(null);
    },
    /** The work was saved. */
    clear: () => {
      done.current = true;
      localStorage.removeItem(key);
    },
  };
}
