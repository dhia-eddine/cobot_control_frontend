"use client";

import { useEffect, useState } from "react";
import api from "@/app/services/api";
import { getSession, type Role } from "@/lib/session";

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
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

/** The signed-in user: at once from the session, then as the backend knows them. */
export function useCurrentUser() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const session = getSession();
    setIsLoading(false);
    if (!session) return;
    setUser({ id: session.sub, name: session.name ?? "User", email: session.email, role: session.role });
    let cancelled = false;
    api
      .get<CurrentUser>(`/users/${session.sub}`)
      .then(({ data }) => !cancelled && setUser(data))
      .catch(() => undefined); // what the session says is good enough; SessionGuard handles an expired one
    return () => {
      cancelled = true;
    };
  }, []);

  return { user, isLoading };
}
