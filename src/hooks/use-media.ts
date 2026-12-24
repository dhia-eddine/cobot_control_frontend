"use client";
import { useSyncExternalStore } from "react";

/** Whether a media query matches; false on the server. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (changed) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", changed);
      return () => m.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}
export const useIsWide = () => useMedia("(min-width: 1024px)");

/** Whether the page is dark now, whoever decided that. */
export function useIsDark() {
  return useSyncExternalStore(
    (changed) => {
      const o = new MutationObserver(changed);
      o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => o.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => false
  );
}
