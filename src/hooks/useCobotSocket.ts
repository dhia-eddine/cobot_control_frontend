import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

// IMPORTANT: Change this to your socket server address, not the robot's IP
// This should point to where your Python server is running
const SOCKET_URL = "http://192.168.8.100:5000"; // Change to your Socket.IO server IP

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

    // Enhanced Socket.IO configuration with debugging
    const socket = io(SOCKET_URL, {
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 10000,
      transports: ["websocket", "polling"], // Try WebSocket first, fall back to polling
    });

    // Make the socket globally accessible for debugging
    (window as any).__COBOT_SOCKET_INSTANCE = socket;
    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("Socket connected successfully to", SOCKET_URL);
      setSocketStatus("connected");
      setIsConnected(true);
      setReconnectAttempts(0);
      onStatus?.({ status: "connected" });

      // Register for trajectory events directly here to ensure they're set up
      socket.on("trajectory_start", (data) => {
        console.log("Socket received trajectory_start:", data);
      });

      socket.on("trajectory_end", (data) => {
        console.log("Socket received trajectory_end:", data);
      });
    });

    socket.on("disconnect", (reason) => {
      console.log(`Socket disconnected: ${reason}`);
      setSocketStatus("disconnected");
      setIsConnected(false);
      onStatus?.({ status: "disconnected" });
    });

    socket.on("connect_error", (error) => {
      const attempts = reconnectAttempts + 1;
      setReconnectAttempts(attempts);

      console.error(`Socket connection error (attempt ${attempts}/5):`, error);
      setSocketStatus("connection_error");
      setIsConnected(false);

      const errorMsg = {
        message: `Connection error: ${error.message}. Make sure the robot server is running at ${SOCKET_URL}`,
        attempt: attempts,
      };

      onError?.(errorMsg);

      // If we've tried 5 times, stop trying to reconnect automatically
      if (attempts >= 5) {
        socket.disconnect();
      }
    });

    socket.on("robot_state", (data: RobotState) => {
      onState?.(data);
    });

    socket.on("robot_status", (data) => {
      setSocketStatus(data.status);
      onStatus?.(data);
    });

    socket.on("robot_error", (data) => {
      console.error("Robot error received:", data);
      onError?.(data);
    });

    socket.on("error", (error) => {
      console.error("Socket general error:", error);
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
    // Convert to array of arrays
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
    socket: socketRef.current, // Export the socket for direct access if needed
  };
}
