"use client";
import { useEffect, type RefObject } from "react";

/**
 * For whatever holds Stop at the bottom of a page. It stays above dialogs and menus and can be pressed while one is open;
 * its height goes to --desk, so that dialogs keep out of its way.
 */
export const DESK = "sticky bottom-0 z-[55] pointer-events-auto";
export function useDesk(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = document.documentElement.style;
    const o = new ResizeObserver(() => root.setProperty("--desk", `${ref.current?.offsetHeight ?? 0}px`));
    o.observe(ref.current!);
    return () => {
      o.disconnect();
      root.removeProperty("--desk");
    };
  }, [ref]);
}
