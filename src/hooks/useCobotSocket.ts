import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

// Address of the Python robot bridge (rtde_test.py), not the robot's IP.
// Set NEXT_PUBLIC_SOCKET_URL in .env.local to change it.
const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:5000";

/** Live sample from the bridge's "robot_pose" event (UR base frame, meters / radians). */
export type RobotPose = {
  q: number[]; // 6 joint angles
  tcp: number[]; // x, y, z, rx, ry, rz
  robot_mode: number;
  safety_mode: number;
  runtime_state: number;
  t: number; // bridge timestamp (s)
  /** Spray gun during a paint run: on/off and an id that changes with every run. */
  gun?: { on: boolean; run: number };
  /** The bridge can bring the arm to the start of a job (older versions cannot). */
  approach?: boolean;
  receivedAt?: number; // browser time (ms), set on arrival
};

type RobotState = {
  timestamp: number;
  robot_mode: any;
  safety_mode: any;
  actual_q: any;
  actual_TCP_pose: any;
  actual_TCP_speed: any;
  actual_TCP_force: any;
  speed_scaling: any;
  runtime_state: any;
  robot_status_bits: any;
  safety_status_bits: any;
};

export function useCobotSocket({
  onState,
  onStatus,
  onError,
}: {
  onState?: (state: RobotState) => void;
  onStatus?: (status: any) => void;
  onError?: (error: any) => void;
}) {
  const socketRef = useRef<Socket | null>(null);
  const livePoseRef = useRef<RobotPose | null>(null);
  const [socketStatus, setSocketStatus] = useState<string | null>(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socket = io(SOCKET_URL, {
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 10000,
      transports: ["websocket", "polling"],
    });

    (window as any).__COBOT_SOCKET_INSTANCE = socket;
    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketStatus("connected");
      setIsConnected(true);
      setReconnectAttempts(0);
      onStatus?.({ status: "connected" });
    });

    socket.on("disconnect", (_reason) => {
      setSocketStatus("disconnected");
      setIsConnected(false);
      onStatus?.({ status: "disconnected" });
    });

    socket.on("connect_error", (error) => {
      const attempts = reconnectAttempts + 1;
      setReconnectAttempts(attempts);
      setSocketStatus("connection_error");
      setIsConnected(false);

      const errorMsg = {
        message: `Connection error: ${error.message}. Make sure the robot server is running at ${SOCKET_URL}`,
        attempt: attempts,
      };
      onError?.(errorMsg);
      if (attempts >= 5) socket.disconnect();
    });

    socket.on("robot_state", (data: RobotState) => {
      onState?.(data);
    });

    // ~20 Hz joint stream for the 3D digital twin. Stored in a ref (not state)
    // so it never re-renders the page; the 3D viewer reads it every frame.
    socket.on("robot_pose", (data: RobotPose) => {
      livePoseRef.current = { ...data, receivedAt: Date.now() };
    });
    socket.on("disconnect", () => {
      livePoseRef.current = null;
    });

    socket.on("robot_status", (data) => {
      setSocketStatus(data.status);
      onStatus?.(data);
    });

    socket.on("robot_error", (data) => {
      onError?.(data);
    });

    socket.on("error", (error) => {
      onError?.({ message: `Socket error: ${error}` });
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconnectAttempts]);

  function start() {
    if (!socketRef.current?.connected) {
      onError?.({ message: "Cannot start - not connected to robot server" });
      return;
    }
    socketRef.current.emit("start");
  }

  function stop() {
    if (!socketRef.current?.connected) {
      onError?.({ message: "Cannot stop - not connected to robot server" });
      return;
    }
    socketRef.current.emit("stop");
  }

  function pause() {
    if (!socketRef.current?.connected) {
      onError?.({ message: "Cannot pause - not connected to robot server" });
      return;
    }
    socketRef.current.emit("pause");
  }

  function powerOn() {
    if (!socketRef.current?.connected) {
      onError?.({ message: "Cannot power on - not connected to robot server" });
      return;
    }
    socketRef.current.emit("power_on");
  }

  function powerOff() {
    if (!socketRef.current?.connected) {
      onError?.({
        message: "Cannot power off - not connected to robot server",
      });
      return;
    }
    socketRef.current.emit("power_off");
  }

  function brakeRelease() {
    if (!socketRef.current?.connected) {
      onError?.({
        message: "Cannot brake release - not connected to robot server",
      });
      return;
    }
    socketRef.current.emit("brake_release");
  }

  function reconnect() {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current.connect();
      setReconnectAttempts(0);
    }
  }

  function sendSetpoints(
    points: {
      x: number;
      y: number;
      z: number;
      roll: number;
      pitch: number;
      yaw: number;
    }[],
    /** Paint job of this trajectory: the bridge uses it to measure glue use for the KPIs. */
    paint?: { spray: boolean[]; gun: { flow: number; color: string } } | null,
    /** Joint poses to drive through before the first point, planned from the pose `from`. */
    approach?: { from: number[]; route: number[][] } | null
  ) {
    if (!socketRef.current?.connected) {
      onError?.({
        message: "Cannot set setpoints - not connected to robot server",
      });
      return;
    }
    const setpoints = points.map((pt) => [
      pt.x,
      pt.y,
      pt.z,
      pt.roll,
      pt.pitch,
      pt.yaw,
    ]);
    socketRef.current.emit("set_setpoints", {
      setpoints,
      paint: paint ? { spray: paint.spray, flow_ml_min: paint.gun.flow, color: paint.gun.color } : null,
      approach: approach ?? null,
    });
  }

  return {
    start,
    stop,
    pause,
    sendSetpoints,
    reconnect,
    socketStatus,
    isConnected: isConnected,
    powerOn,
    powerOff,
    brakeRelease,
    socket: socketRef.current,
    livePoseRef,
  };
}
