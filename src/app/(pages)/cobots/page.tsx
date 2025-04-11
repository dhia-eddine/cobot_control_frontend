"use client";
import { useState, useEffect, useRef } from "react";
import { NextPage } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PlusCircle,
  Trash2,
  MoreVertical,
  Sliders,
  Activity,
  List,
  Plus,
} from "lucide-react";
import axios from "axios";
import cobot_img from "@/lib/images/cobot_img.png";

interface Cobot {
  reference: string;
  ipAddress: string;
}

interface DropdownState {
  [key: string]: boolean;
}

const CobotList: NextPage = () => {
  const router = useRouter();
  const [cobots, setCobots] = useState<Cobot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState<DropdownState>({});
  const dropdownRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  // Split the useEffect into two separate effects for clarity and to avoid unnecessary rerenders
  useEffect(() => {
    const fetchCobots = async () => {
      try {
        setLoading(true);
        const response = await axios.get("http://localhost:3000/cobots", {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        });
        setCobots(response.data);
        setError(null);
      } catch (err) {
        setError("Failed to fetch cobots. Please try again later.");
        console.error("Error fetching cobots:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchCobots();
  }, []); // Only run once when component mounts

  // Separate useEffect for click outside handler
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const clickedElement = event.target as Node;

      Object.keys(dropdownRefs.current).forEach((reference) => {
        if (
          dropdownRefs.current[reference] &&
          !dropdownRefs.current[reference]?.contains(clickedElement) &&
          dropdownOpen[reference]
        ) {
          setDropdownOpen((prev) => ({ ...prev, [reference]: false }));
        }
      });
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []); // Run only once when component mounts

  const handleDeleteCobot = async (reference: string) => {
    if (window.confirm("Are you sure you want to delete this cobot?")) {
      try {
        await axios.delete(`http://localhost:3000/cobots/${reference}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        });
        setCobots(cobots.filter((cobot) => cobot.reference !== reference));
      } catch (err) {
        setError("Failed to delete cobot. Please try again.");
        console.error("Error deleting cobot:", err);
      }
    }
  };

  const toggleDropdown = (reference: string, event: React.MouseEvent) => {
    // Prevent event propagation to avoid triggering the outside click handler immediately
    event.stopPropagation();

    setDropdownOpen((prev) => ({
      ...prev,
      [reference]: !prev[reference],
    }));
  };

  const navigateToCobot = (reference: string) => {
    router.push(`http://localhost:3001/cobots/${reference}`);
  };

  const navigateToSpecificPage = (reference: string, page: string) => {
    if (page === "create") {
      router.push(`/cobots/${reference}/trajectories/create`);
    } else {
      router.push(`/cobots/${reference}?tab=${page}`);
    }
    setDropdownOpen((prev) => ({ ...prev, [reference]: false }));
  };

  return (
    <main className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-800">Cobots</h1>
        <Link
          href="cobots/CreateCobot"
          className="bg-teal-500 hover:bg-teal-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
        >
          <PlusCircle size={20} />
          <span>Add Cobot</span>
        </Link>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-500"></div>
        </div>
      ) : error ? (
        <div
          className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative"
          role="alert"
        >
          <span className="block sm:inline">{error}</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {cobots.map((cobot) => (
            <div
              key={cobot.reference}
              className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200"
            >
              <div className="p-4 bg-teal-500 text-white flex justify-between items-center">
                <h2 className="text-xl font-semibold truncate">
                  {cobot.reference}
                </h2>
                <div
                  className="relative"
                  ref={(el) => {
                    dropdownRefs.current[cobot.reference] = el;
                  }}
                >
                  <button
                    onClick={(e) => toggleDropdown(cobot.reference, e)}
                    className="text-white p-1 rounded-full hover:bg-teal-600 transition-colors"
                    aria-haspopup="true"
                    aria-expanded={dropdownOpen[cobot.reference] || false}
                  >
                    <MoreVertical size={20} />
                  </button>
                  {dropdownOpen[cobot.reference] && (
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg z-10 border border-gray-200">
                      <div className="py-1">
                        <button
                          onClick={() =>
                            navigateToSpecificPage(cobot.reference, "control")
                          }
                          className="flex items-center w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          <Sliders size={16} className="mr-2" />
                          Control
                        </button>
                        <button
                          onClick={() =>
                            navigateToSpecificPage(cobot.reference, "kpi")
                          }
                          className="flex items-center w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          <Activity size={16} className="mr-2" />
                          KPI Monitoring
                        </button>
                        <button
                          onClick={() =>
                            navigateToSpecificPage(
                              cobot.reference,
                              "trajectories"
                            )
                          }
                          className="flex items-center w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          <List size={16} className="mr-2" />
                          Trajectories
                        </button>
                        <div className="border-t border-gray-100 my-1"></div>
                        <button
                          onClick={() =>
                            navigateToSpecificPage(cobot.reference, "create")
                          }
                          className="flex items-center w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                        >
                          <Plus size={16} className="mr-2" />
                          Create New Trajectory
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="p-4">
                <div
                  className="flex justify-center mb-4 cursor-pointer"
                  onClick={() => navigateToCobot(cobot.reference)}
                >
                  <img
                    src={cobot_img.src}
                    alt="robot"
                    className="h-32 w-32 hover:opacity-80 transition-opacity"
                  />
                </div>
                <div className="space-y-2">
                  <p className="text-gray-600">
                    <span className="font-medium">IP Address:</span>{" "}
                    {cobot.ipAddress}
                  </p>
                  <p className="text-gray-600">
                    <span className="font-medium">Status:</span>{" "}
                    <span className="text-green-500">Online</span>
                  </p>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-200 flex justify-end">
                  <button
                    onClick={() => handleDeleteCobot(cobot.reference)}
                    className="text-red-500 hover:text-red-700 flex items-center gap-1 transition-colors"
                  >
                    <Trash2 size={16} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && cobots.length === 0 && !error && (
        <div className="flex flex-col items-center justify-center h-64 bg-gray-50 rounded-lg border border-gray-200 p-8">
          <img
            src="/empty-state.svg"
            alt="No cobots"
            className="h-32 w-32 mb-4 opacity-60"
          />
          <h3 className="text-xl font-medium text-gray-700 mb-2">
            No cobots found
          </h3>
          <p className="text-gray-500 mb-4 text-center">
            Get started by adding your first cobot.
          </p>
          <Link
            href="/CreateCobot"
            className="bg-teal-500 hover:bg-teal-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
          >
            <PlusCircle size={20} />
            <span>Add Cobot</span>
          </Link>
        </div>
      )}
    </main>
  );
};

export default CobotList;
