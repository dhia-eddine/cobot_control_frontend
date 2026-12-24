import { jwtDecode } from "jwt-decode";

export type Role = "admin" | "operator";

/** What the backend writes in the token at sign-in. */
export interface Session {
  sub: number;
  email: string;
  name?: string;
  role: Role;
  /** Seconds since 1970. */
  exp: number;
}

const KEY = "access_token";

export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(KEY));
export const setToken = (token: string) => localStorage.setItem(KEY, token);
export const clearToken = () => localStorage.removeItem(KEY);

/** The signed-in user according to the token, or null when there is none, it is unreadable or it has expired. */
export function getSession(token = getToken(), now = Date.now()): Session | null {
  if (!token) return null;
  try {
    const session = jwtDecode<Session>(token);
    return session.exp * 1000 > now ? session : null;
  } catch {
    return null;
  }
}

/**
 * Whether an arm is moving that was started or is being watched in this window. The session guard then waits with
 * sending the user to the sign-in page: that would take the Stop button away from them.
 */
let jobRunning = false;
export const setJobRunning = (running: boolean) => {
  jobRunning = running;
};
export const isJobRunning = () => jobRunning;
