import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

// IMPORTANT: Change this to your socket server address, not the robot's IP
const SOCKET_URL = "http://192.168.1.13:5000"; // Change to your Socket.IO server IP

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
  const [socketStatus, setSocketStatus] = useState<string | null>(null);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    console.log(`Attempting to connect to Socket.IO server at: ${SOCKET_URL}`);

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

      socket.on("trajectory_start", (data) => {
        // Optionally handle
      });

      socket.on("trajectory_end", (data) => {
        // Optionally handle
      });
    });

    socket.on("disconnect", (reason) => {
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

  // Functions to control the robot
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

  // Manual reconnect function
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
    }[]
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
    socketRef.current.emit("set_setpoints", { setpoints });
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
  };
}
