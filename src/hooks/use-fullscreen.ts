"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Full screen for one element. Where the browser does not allow it, the element covers the page instead (class names are up to the caller). */
export function useFullscreen() {
  const ref = useRef<HTMLDivElement>(null);
  const [native, setNative] = useState(false);
  const [cover, setCover] = useState(false);

  useEffect(() => {
    const changed = () => {
      const on = !!ref.current && document.fullscreenElement === ref.current;
      setNative(on);
      if (on) setCover(false); // came after all
    };
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  useEffect(() => {
    if (!cover) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the page behind it does not scroll
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setCover(false);
    window.addEventListener("keydown", escape);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", escape);
    };
  }, [cover]);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (cover) return setCover(false);
    const el = ref.current;
    if (!el?.requestFullscreen) return setCover(true);
    el.requestFullscreen().catch(() => setCover(true));
    // Some embedded browsers never answer
    setTimeout(() => !document.fullscreenElement && setCover(true), 700);
  }, [cover]);

  return { ref, full: native || cover, toggle };
}
