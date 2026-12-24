const KEY = "robots";

export interface KnownRobot {
  reference: string;
  /** Its arm was moving, or its job paused, when this browser last heard of it. */
  moving: boolean;
}

/** Kept in this browser, so that there is a Stop for them when the backend is down or the session is over. */
export function rememberRobots(robots: KnownRobot[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(robots.map(({ reference, moving }) => ({ reference, moving }))));
  } catch {
    // full or blocked: then only the robots on the page are known
  }
}

export function knownRobots(): KnownRobot[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((r): r is KnownRobot => typeof r?.reference === "string").map((r) => ({ reference: r.reference, moving: !!r.moving })) : [];
  } catch {
    return [];
  }
}

/** The robot that an address of this app is about, or null. */
export function robotInPath(path: string): string | null {
  const reference = path.match(/^\/cobots\/([^/?#]+)/)?.[1];
  if (!reference || reference === "CreateCobot") return null;
  try {
    return decodeURIComponent(reference);
  } catch {
    return null;
  }
}
