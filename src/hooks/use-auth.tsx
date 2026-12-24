"use client";
import { useEffect, useState } from "react";
import { getSession } from "@/lib/session";

/** Whether the signed-in user is an administrator. Only decides what is shown: the backend checks every request itself. */
export function useAuth() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const check = () => setIsAdmin(getSession()?.role === "admin");
    check();
    setIsLoading(false);
    window.addEventListener("storage", check); // signed in or out in another tab
    return () => window.removeEventListener("storage", check);
  }, []);

  return { isAdmin, isLoading };
}
