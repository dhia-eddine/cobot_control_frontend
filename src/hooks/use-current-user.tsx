"use client";

import { useEffect, useState } from "react";
import { jwtDecode } from "jwt-decode";
import { API_CONFIG } from "@/configs";

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface DecodedToken {
  sub: number;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

export function getInitials(name?: string, email?: string): string {
  if (name && name !== "User") {
    const parts = name.trim().split(/\s+/);
    const first = parts[0]?.[0] ?? "";
    const second =
      parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] ?? "";
    return (first + second).toUpperCase();
  }
  return email ? email[0].toUpperCase() : "?";
}

/** Reads the signed-in user from the stored JWT and enriches it from the API. */
export function useCurrentUser() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setUser(null);
        setIsLoading(false);
        return;
      }
      try {
        const decoded = jwtDecode<DecodedToken>(token);
        const response = await fetch(
          `${API_CONFIG.API_URL}/users/${decoded.sub}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const apiUser = response.ok ? await response.json() : null;
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem("access_token");
        }
        if (!cancelled) {
          setUser({
            id: decoded.sub,
            name: apiUser?.name || "User",
            email: decoded.email,
            role: decoded.role === "admin" ? "admin" : "operator",
          });
        }
      } catch (error) {
        console.error("Failed to decode token or fetch user:", error);
        localStorage.removeItem("access_token");
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { user, isLoading };
}
