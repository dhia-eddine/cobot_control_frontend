"use client";
import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import dynamic from "next/dynamic";
import { API_CONFIG } from "@/configs";

// Dynamically import the 3D viewer so it only runs client-side (Three.js)
const Trajectory3DViewer = dynamic(
  () => import("@/components/Trajectory3DViewer"),
  { ssr: false }
);

interface TrajectoryPoint {
  x: number; // Meters (-1 to 1)
  y: number; // Meters (-1 to 1)
  z: number; // Meters (-1 to 1)
  roll: number; // Radians (-PI to PI)
  pitch: number; // Radians (-PI to PI)
  yaw: number; // Radians (-PI to PI)
}

const CreateTrajectory = () => {
  const router = useRouter();
  const params = useParams();
  const cobotReference = params.reference as string;

  const [trajectoryName, setTrajectoryName] = useState<string>("");
  const [points, setPoints] = useState<TrajectoryPoint[]>([]); // Stores converted points
  const [currentPoint, setCurrentPoint] = useState<TrajectoryPoint>({
    // Represents UI input values
    x: 0, // UI will be -360 to 360
    y: 0, // UI will be -360 to 360
    z: 0, // UI will be -360 to 360
    roll: 0, // UI will be -360 to 360 degrees
    pitch: 0, // UI will be -360 to 360 degrees
    yaw: 0, // UI will be -360 to 360 degrees
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savedPointsStrings, setSavedPointsStrings] = useState<string[]>([]);

  const handlePositionChange = (joint: string, value: number) => {
    const updatedPoint = { ...currentPoint };

    switch (joint) {
      case "baseRotation":
        updatedPoint.x = value;
        break;
      case "shoulder":
        updatedPoint.y = value;
        break;
      case "elbow":
        updatedPoint.z = value;
        break;
      case "wrist1":
        updatedPoint.roll = value;
        break;
      case "wrist2":
        updatedPoint.pitch = value;
        break;
      case "wrist3":
        updatedPoint.yaw = value;
        break;
    }

    setCurrentPoint(updatedPoint);
  };

  const normalizeAngle = (degrees: number): number => {
    // Convert degrees (-360 to 360) to radians
    let radians = degrees * (Math.PI / 180);
    // Normalize radians to -PI to PI range
    radians = radians % (2 * Math.PI); // Bring into range (-2PI, 2PI)
    if (radians > Math.PI) {
      radians -= 2 * Math.PI;
    } else if (radians < -Math.PI) {
      radians += 2 * Math.PI;
    }
    return radians;
  };

  const savePoint = () => {
    const convertedPoint: TrajectoryPoint = {
      x: currentPoint.x / 360, // Scale UI input (-360 to 360) to meters (-1 to 1)
      y: currentPoint.y / 360, // Scale UI input (-360 to 360) to meters (-1 to 1)
      z: currentPoint.z / 360, // Scale UI input (-360 to 360) to meters (-1 to 1)
      roll: normalizeAngle(currentPoint.roll),
      pitch: normalizeAngle(currentPoint.pitch),
      yaw: normalizeAngle(currentPoint.yaw),
    };

    setPoints([...points, convertedPoint]);

    const pointStr = `x=${convertedPoint.x.toFixed(
      3
    )}m, y=${convertedPoint.y.toFixed(3)}m, z=${convertedPoint.z.toFixed(
      3
    )}m, roll=${convertedPoint.roll.toFixed(
      3
    )}rad, pitch=${convertedPoint.pitch.toFixed(
      3
    )}rad, yaw=${convertedPoint.yaw.toFixed(3)}rad`;
    setSavedPointsStrings([...savedPointsStrings, pointStr]);
  };

  const resetTrajectory = () => {
    setPoints([]);
    setCurrentPoint({ x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 });
    setSavedPointsStrings([]);
  };

  const saveTrajectory = async () => {
    if (!trajectoryName || trajectoryName.trim() === "") {
      setError("Trajectory name is required");
      return;
    }
    if (points.length < 1) {
      setError("At least one saved point is required");
      return;
    }
    if (!cobotReference) {
      setError(
        "Cobot reference is missing. Please try again or contact support."
      );
      console.error("Missing cobotReference:", cobotReference);
      return;
    }
    try {
      setLoading(true);
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories/create`,
        {
          name: trajectoryName,
          configuration: points, // Send converted points
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      router.push(`/cobots/${cobotReference}`);
    } catch (err) {
      setError("Failed to save trajectory. Please try again.");
      console.error("Error saving trajectory:", err);
    } finally {
      setLoading(false);
    }
  };

  const executeTrajectory = async () => {
    if (points.length < 1) {
      setError("At least one saved point is required");
      return;
    }
    try {
      setLoading(true);
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories/execute`,
        {
          configuration: points, // Send converted points
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setError(null);
    } catch (err) {
      setError("Failed to execute trajectory. Please try again.");
      console.error("Error executing trajectory:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="container mx-auto px-2 sm:px-4 py-4 sm:py-8 max-w-full sm:max-w-6xl">
      <div className="flex flex-col sm:flex-row justify-between items-center mb-6 sm:mb-8 gap-2 sm:gap-0">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800">
          Create New Trajectory
        </h1>
        <Link
          href={`/cobots/${cobotReference}`}
          className="bg-gray-500 hover:bg-gray-600 text-white px-3 sm:px-4 py-2 rounded-lg transition-colors text-sm sm:text-base"
        >
          Back
        </Link>
      </div>

      {error && (
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-3 sm:px-4 py-2 sm:py-3 rounded relative mb-4 text-sm sm:text-base"
          role="alert"
        >
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 border border-gray-200">
          <div className="mb-4 sm:mb-6">
            <label
              htmlFor="trajectoryName"
              className="block text-xs sm:text-sm font-medium text-gray-700 mb-1"
            >
              Trajectory Name
            </label>
            <input
              type="text"
              id="trajectoryName"
              className="w-full p-2 border border-gray-300 rounded-md text-xs sm:text-base"
              value={trajectoryName}
              onChange={(e) => setTrajectoryName(e.target.value)}
              placeholder="Enter trajectory name"
            />
          </div>

          <div className="space-y-2 sm:space-y-4">
            <h3 className="text-base sm:text-lg font-semibold text-gray-700">
              Position Control (UI units: Degrees)
            </h3>

            <div className="space-y-2 sm:space-y-4">
              {[
                {
                  label: "Base Rotation (X)", // UI input range: -360 to 360
                  joint: "baseRotation",
                  min: -360,
                  max: 360,
                  value: currentPoint.x,
                },
                {
                  label: "Shoulder (Y)", // UI input range: -360 to 360
                  joint: "shoulder",
                  min: -360,
                  max: 360,
                  value: currentPoint.y,
                },
                {
                  label: "Elbow (Z)", // UI input range: -360 to 360
                  joint: "elbow",
                  min: -360,
                  max: 360,
                  value: currentPoint.z,
                },
                {
                  label: "Wrist 1 (Roll)", // UI input range: -360 to 360 deg
                  joint: "wrist1",
                  min: -360,
                  max: 360,
                  value: currentPoint.roll,
                },
                {
                  label: "Wrist 2 (Pitch)", // UI input range: -360 to 360 deg
                  joint: "wrist2",
                  min: -360,
                  max: 360,
                  value: currentPoint.pitch,
                },
                {
                  label: "Wrist 3 (Yaw)", // UI input range: -360 to 360 deg
                  joint: "wrist3",
                  min: -360,
                  max: 360,
                  value: currentPoint.yaw,
                },
              ].map(({ label, joint, min, max, value }) => (
                <div key={joint}>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                    {label}
                  </label>
                  <div className="flex items-center space-x-2">
                    <div className="flex-grow flex items-center">
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step="0.1" // Adjusted step for larger range (e.g., 0.1 or 1)
                        value={value}
                        onChange={(e) =>
                          handlePositionChange(
                            joint,
                            parseFloat(e.target.value)
                          )
                        }
                        className="w-full"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="number"
                        min={min}
                        max={max}
                        step="0.1" // Adjusted step
                        value={value}
                        onChange={(e) =>
                          handlePositionChange(
                            joint,
                            parseFloat(e.target.value)
                          )
                        }
                        className="w-20 text-xs sm:text-sm text-gray-600 border rounded p-1"
                      />
                      <span className="text-xs sm:text-sm text-gray-600">
                        °
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 sm:mt-6 flex flex-col sm:flex-row gap-2 sm:space-x-4">
            <button
              onClick={savePoint}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors text-sm sm:text-base"
            >
              Save Point
            </button>
            <button
              onClick={resetTrajectory}
              className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg transition-colors text-sm sm:text-base"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 border border-gray-200">
          <h3 className="text-base sm:text-lg font-semibold text-gray-700 mb-3 sm:mb-4">
            Trajectory Points (Saved Values)
          </h3>

          {points.length === 0 ? (
            <div className="text-gray-500 italic text-xs sm:text-base">
              No points saved yet
            </div>
          ) : (
            <div className="space-y-2 mb-4 sm:mb-6 max-h-40 sm:max-h-64 overflow-y-auto">
              {points.map((point, index) => (
                <div
                  key={index}
                  className="p-2 bg-gray-50 border border-gray-200 rounded text-xs sm:text-base"
                >
                  <span className="font-medium">Point {index + 1}:</span>{" "}
                  {`x=${point.x.toFixed(3)}m, y=${point.y.toFixed(
                    3
                  )}m, z=${point.z.toFixed(3)}m, roll=${point.roll.toFixed(
                    3
                  )}rad, pitch=${point.pitch.toFixed(
                    3
                  )}rad, yaw=${point.yaw.toFixed(3)}rad`}
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 sm:mt-6 flex flex-col gap-2">
            <button
              onClick={saveTrajectory}
              disabled={loading}
              className="bg-teal-500 hover:bg-teal-600 text-white px-4 py-2 rounded-lg transition-colors disabled:bg-gray-400 text-sm sm:text-base"
            >
              {loading ? "Saving..." : "Save Trajectory"}
            </button>

            <button
              onClick={executeTrajectory}
              disabled={loading || points.length === 0}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors disabled:bg-gray-400 text-sm sm:text-base"
            >
              Execute Trajectory
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 sm:mt-6 bg-white rounded-lg shadow-md p-3 sm:p-4 md:p-6 border border-gray-200">
        <h3 className="text-base sm:text-lg font-semibold text-gray-700 mb-2 sm:mb-4">
          Visualization Trajectory
        </h3>
        <div className="h-56 sm:h-[500px] md:h-[650px] bg-gray-100 flex items-center justify-center rounded-lg overflow-hidden">
          <div className="w-full h-full">
            {/* Ensure Trajectory3DViewer expects points in meters and radians (-PI to PI for angles) */}
            <Trajectory3DViewer points={points} pointSize={0.8} />
          </div>
        </div>
      </div>
    </main>
  );
};

export default CreateTrajectory;
