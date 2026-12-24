import { io } from "socket.io-client";
import { API_CONFIG } from "@/configs";
import { getToken } from "@/lib/session";

const ANSWER_TIMEOUT = 12_000; // the bridge may need some seconds when the robot answers slowly

/** Stops a robot from anywhere in the app. Returns what went wrong, or null when the bridge confirmed the stop. */
export function stopRobot(reference: string): Promise<string | null> {
  return new Promise((resolve) => {
    const socket = io(API_CONFIG.SOCKET_URL, {
      auth: { token: getToken(), cobot: reference },
      forceNew: true,
      reconnection: false,
      timeout: 5000,
      transports: ["websocket"],
    });
    const finish = (problem: string | null) => {
      clearTimeout(silence);
      socket.disconnect();
      resolve(problem);
    };
    const silence = setTimeout(() => finish("The robot bridge did not answer."), 6000);
    socket.on("connect_error", (e: Error & { type?: string }) => {
      // Only a refusal by the bridge comes with words for the user
      finish(e.type === "TransportError" || e.message === "timeout" ? "The robot bridge does not answer." : e.message);
    });
    socket.on("bridge_info", async () => {
      clearTimeout(silence);
      try {
        const reply = await socket.timeout(ANSWER_TIMEOUT).emitWithAck("stop", null);
        finish(reply.ok ? null : reply.message ?? "The stop failed.");
      } catch {
        finish("The robot bridge did not confirm the stop.");
      }
    });
  });
}
