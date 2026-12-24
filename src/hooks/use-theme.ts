"use client";
import { useEffect, useState } from "react";
import { DARK_QUERY, THEME_KEY } from "@/lib/theme-script";

export type Theme = "light" | "dark" | "system";

const apply = (theme: Theme) =>
  document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && window.matchMedia(DARK_QUERY).matches));

/** The chosen look, kept in this browser. "system" follows the computer's setting. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    setTheme((localStorage.getItem(THEME_KEY) as Theme | null) ?? "system");
  }, []);
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const follow = () => theme === "system" && apply("system");
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, [theme]);
  return {
    theme,
    setTheme: (next: Theme) => {
      localStorage.setItem(THEME_KEY, next);
      setTheme(next);
      apply(next);
    },
  };
}
