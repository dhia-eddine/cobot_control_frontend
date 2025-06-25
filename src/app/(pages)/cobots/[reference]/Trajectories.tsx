"use client";
import Link from "next/link";
import axios from "axios";
import { Plus, Trash2, List } from "lucide-react";
import { useState } from "react";
import { API_CONFIG } from "@/configs";

interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

interface Trajectory {
  id: number;
  name: string;
  configuration: TrajectoryPoint[];
  cobotReference?: string;
  updatedAt?: Date;
}

interface TrajectoriesProps {
  cobotReference: string;
  trajectories: Trajectory[];
  handleSelectTask: (trajectoryId: number, name: string) => void;
  onDeleteTrajectory: (id: number) => void;
}

const Trajectories = ({
  cobotReference,
  trajectories,
  handleSelectTask,
  onDeleteTrajectory,
}: TrajectoriesProps) => {
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showConfirm, setShowConfirm] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteTrajectory = async (id: number) => {
    setDeletingId(id);
    setDeleteError(null);
    try {
      await axios.delete(
        `${API_CONFIG.API_URL}/cobots/${cobotReference}/trajectories/${id}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setShowConfirm(null);
      onDeleteTrajectory(id);
    } catch (err) {
      setDeleteError("Failed to delete trajectory. Please try again.");
      console.error("Error deleting trajectory:", err);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
        <div className="p-4 bg-gray-50 border-b border-gray-200 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-gray-800">
            Available Trajectories
          </h3>
          <Link
            href={`/cobots/${cobotReference}/trajectories/create`}
            className="bg-teal-500 hover:bg-teal-600 text-white px-3 py-1 rounded-lg flex items-center gap-1 text-sm transition-colors"
          >
            <Plus size={16} />
            <span>New Trajectory</span>
          </Link>
        </div>
        <div className="p-4">
          {trajectories.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      Name
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      Points
                    </th>
                    <th
                      scope="col"
                      className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {trajectories.map((trajectory) => (
                    <tr key={trajectory.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {trajectory.name}
                        </div>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-500">
                          {trajectory.configuration
                            ? trajectory.configuration.length
                            : 0}{" "}
                          points
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end space-x-2">
                          {showConfirm === trajectory.id ? (
                            <div className="flex items-center space-x-2">
                              <span className="text-sm text-gray-700">
                                Confirm?
                              </span>
                              <button
                                onClick={() =>
                                  handleDeleteTrajectory(trajectory.id)
                                }
                                disabled={deletingId === trajectory.id}
                                className={`px-2 py-1 rounded text-white bg-red-600 hover:bg-red-700 transition-colors text-xs font-semibold ${
                                  deletingId === trajectory.id
                                    ? "opacity-50 cursor-not-allowed"
                                    : ""
                                }`}
                              >
                                {deletingId === trajectory.id
                                  ? "Deleting..."
                                  : "Yes, Delete"}
                              </button>
                              <button
                                onClick={() => setShowConfirm(null)}
                                disabled={deletingId === trajectory.id}
                                className="px-2 py-1 rounded text-gray-600 bg-gray-200 hover:bg-gray-300 transition-colors text-xs font-semibold"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setShowConfirm(trajectory.id)}
                              className="text-red-600 hover:text-red-900 bg-red-50 hover:bg-red-100 px-2 py-1 rounded flex items-center text-xs"
                            >
                              <Trash2 size={14} className="mr-1" />
                              Delete
                            </button>
                          )}
                        </div>
                        {deleteError && deletingId === trajectory.id && (
                          <div className="mt-2 text-xs text-red-500">
                            {deleteError}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12 bg-gray-50 rounded">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 mb-4">
                <List size={24} className="text-gray-400" />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No trajectories found
              </h3>
              <p className="text-gray-500 mb-6">
                Get started by creating your first trajectory
              </p>
              <Link
                href={`/cobots/${cobotReference}/trajectories/create`}
                className="bg-teal-500 hover:bg-teal-600 text-white px-4 py-2 rounded-lg inline-flex items-center transition-colors"
              >
                <Plus size={18} className="mr-2" />
                Create Trajectory
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Trajectories;
