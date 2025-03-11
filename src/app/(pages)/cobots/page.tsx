"use client";
import { useState, useEffect } from "react";
import { NextPage } from "next";
import Head from "next/head";
import Link from "next/link";
import { PlusCircle, Trash2, MoreVertical } from "lucide-react";
import axios from "axios";
import cobot_img from "@/lib/images/cobot_img.png";

interface Cobot {
  reference: string;
  ipAddress: string;
}

const CobotList: NextPage = () => {
  const [cobots, setCobots] = useState<Cobot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchCobots = async () => {
      try {
        setLoading(true);
        const response = await axios.get("http://localhost:3000/cobots");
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
  }, []);

  const handleDeleteCobot = async (reference: string) => {
    if (window.confirm("Are you sure you want to delete this cobot?")) {
      try {
        await axios.delete(`http://localhost:3000/cobots/${reference}`);
        setCobots(cobots.filter((cobot) => cobot.reference !== reference));
      } catch (err) {
        setError("Failed to delete cobot. Please try again.");
        console.error("Error deleting cobot:", err);
      }
    }
  };

  return (
    <>
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800">Cobots</h1>
          <Link
            href="/CreateCobot"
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
                  <button
                    onClick={() => {}}
                    className="text-white p-1 rounded-full hover:bg-teal-600 transition-colors"
                  >
                    <MoreVertical size={20} />
                  </button>
                </div>
                <div className="p-4">
                  <div className="flex justify-center mb-4">
                    <img
                      src={cobot_img.src}
                      alt="robot"
                      className="h-32 w-32"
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
    </>
  );
};

export default CobotList;
