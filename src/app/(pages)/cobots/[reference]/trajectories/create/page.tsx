"use client";
import { useState } from "react";
import { useRouter, useParams } from "next/navigation";
import axios from "axios";
import Link from "next/link";

interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

const CreateTrajectory = () => {
  const router = useRouter();
  const params = useParams();
  const cobotReference = params.reference as string;

  const [trajectoryName, setTrajectoryName] = useState<string>("");
  const [points, setPoints] = useState<TrajectoryPoint[]>([
    { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 },
  ]);
  const [currentPoint, setCurrentPoint] = useState<TrajectoryPoint>({
    x: 0,
    y: 0,
    z: 0,
    roll: 0,
    pitch: 0,
    yaw: 0,
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [savedPoints, setSavedPoints] = useState<string[]>([]);

  // Control sliders for robot position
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

  const savePoint = () => {
    setPoints([...points, { ...currentPoint }]);
    const pointStr = `b=${currentPoint.x}, s=${currentPoint.y}, e=${currentPoint.z}, w1=${currentPoint.roll}, w2=${currentPoint.pitch}, w3=${currentPoint.yaw}`;
    setSavedPoints([...savedPoints, pointStr]);
  };

  const resetTrajectory = () => {
    setPoints([{ x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 }]);
    setCurrentPoint({ x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 });
    setSavedPoints([]);
  };

  const saveTrajectory = async () => {
    if (!trajectoryName || trajectoryName.trim() === "") {
      setError("Trajectory name is required");
      return;
    }

    if (points.length < 2) {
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
        `http://localhost:3000/cobots/${cobotReference}/trajectories/create`,
        {
          name: trajectoryName,
          configuration: points.slice(1), // Remove the initial empty point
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
    if (points.length < 2) {
      setError("At least one saved point is required");
      return;
    }

    try {
      setLoading(true);
      await axios.post(
        `http://localhost:3000/cobots/${cobotReference}/trajectories/execute`,
        {
          configuration: points.slice(1), // Remove the initial empty point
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
    <main className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-800">
          Create New Trajectory
        </h1>
        <Link
          href={`/cobots/${cobotReference}`}
          className="bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
        >
          Back
        </Link>
      </div>

      {error && (
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-4"
          role="alert"
        >
          <span className="block sm:inline">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
          <div className="mb-6">
            <label
              htmlFor="trajectoryName"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Trajectory Name
            </label>
            <input
              type="text"
              id="trajectoryName"
              className="w-full p-2 border border-gray-300 rounded-md"
              value={trajectoryName}
              onChange={(e) => setTrajectoryName(e.target.value)}
              placeholder="Enter trajectory name"
            />
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-700">
              Position Control
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Base Rotation
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={currentPoint.x}
                    onChange={(e) =>
                      handlePositionChange(
                        "baseRotation",
                        parseInt(e.target.value)
                      )
                    }
                    className="w-full"
                  />
                  <span className="ml-2 w-12 text-sm text-gray-600">
                    {currentPoint.x}°
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Shoulder
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="-90"
                    max="90"
                    value={currentPoint.y}
                    onChange={(e) =>
                      handlePositionChange("shoulder", parseInt(e.target.value))
                    }
                    className="w-full"
                  />
                  <span className="ml-2 w-12 text-sm text-gray-600">
                    {currentPoint.y}°
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Elbow
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={currentPoint.z}
                    onChange={(e) =>
                      handlePositionChange("elbow", parseInt(e.target.value))
                    }
                    className="w-full"
                  />
                  <span className="ml-2 w-12 text-sm text-gray-600">
                    {currentPoint.z}°
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Wrist 1
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={currentPoint.roll}
                    onChange={(e) =>
                      handlePositionChange("wrist1", parseInt(e.target.value))
                    }
                    className="w-full"
                  />
                  <span className="ml-2 w-12 text-sm text-gray-600">
                    {currentPoint.roll}°
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Wrist 2
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={currentPoint.pitch}
                    onChange={(e) =>
                      handlePositionChange("wrist2", parseInt(e.target.value))
                    }
                    className="w-full"
                  />
                  <span className="ml-2 w-12 text-sm text-gray-600">
                    {currentPoint.pitch}°
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Wrist 3
                </label>
                <div className="flex items-center">
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    value={currentPoint.yaw}
                    onChange={(e) =>
                      handlePositionChange("wrist3", parseInt(e.target.value))
                    }
                    className="w-full"
                  />
                  <span className="ml-2 w-12 text-sm text-gray-600">
                    {currentPoint.yaw}°
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex space-x-4">
            <button
              onClick={savePoint}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors"
            >
              Save Point
            </button>
            <button
              onClick={resetTrajectory}
              className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg transition-colors"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-700 mb-4">
            Trajectory Points
          </h3>

          {savedPoints.length === 0 ? (
            <div className="text-gray-500 italic">No points saved yet</div>
          ) : (
            <div className="space-y-2 mb-6 max-h-64 overflow-y-auto">
              {savedPoints.map((point, index) => (
                <div
                  key={index}
                  className="p-2 bg-gray-50 border border-gray-200 rounded"
                >
                  <span className="font-medium">Point {index + 1}:</span>{" "}
                  {point}
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-col space-y-4">
            <button
              onClick={saveTrajectory}
              disabled={loading}
              className="bg-teal-500 hover:bg-teal-600 text-white px-4 py-2 rounded-lg transition-colors disabled:bg-gray-400"
            >
              {loading ? "Saving..." : "Save Trajectory"}
            </button>

            <button
              onClick={executeTrajectory}
              disabled={loading || savedPoints.length === 0}
              className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors disabled:bg-gray-400"
            >
              Execute Trajectory
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 bg-white rounded-lg shadow-md p-6 border border-gray-200">
        <h3 className="text-lg font-semibold text-gray-700 mb-4">
          Robot Visualization
        </h3>
        <div className="h-64 bg-gray-100 flex items-center justify-center rounded-lg">
          {/* This would be replaced with an actual robot visualization */}
          <div className="text-center">
            <img
              src="/api/placeholder/300/200"
              alt="Robot visualization placeholder"
              className="mx-auto mb-2"
            />
            <div className="text-gray-500">
              Real-time robot position visualization would appear here
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};

export default CreateTrajectory;
