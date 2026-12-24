// Without settings, the servers are looked for on the computer that served this page.
const host = typeof window === "undefined" ? "localhost" : window.location.hostname;

export const API_CONFIG = {
  /** The NestJS backend. */
  API_URL: process.env.NEXT_PUBLIC_API_URL || `http://${host}:3000`,
  /** The Python robot bridge (rtde_test.py), not the robot itself. */
  SOCKET_URL: process.env.NEXT_PUBLIC_SOCKET_URL || `http://${host}:5000`,
};
