"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import axios from "axios";
import { API_CONFIG } from "@/configs";

interface Cobot {
  reference: string;
  ipAddress: string;
}

// This page should be at: /cobots/[reference]/UpdateCobotIp
const UpdateCobotIp = () => {
  const router = useRouter();
  // Get the reference from the URL, not from search params
  const params = useParams();
  // If using [...slug] in file name, destructure as: const { slug = [] } = params as { slug?: string[] };
  const { reference } = params as { reference?: string };
  const [ipAddress, setIpAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState({ ipAddress: true });

  // Fetch existing cobot's IP
  useEffect(() => {
    const fetchCobot = async () => {
      if (!reference) {
        setError("No cobot reference specified.");
        setFetching(false);
        return;
      }
      try {
        const token = localStorage.getItem("access_token");
        if (!token) {
          router.push("/auth/login");
          return;
        }
        const res = await axios.get<Cobot>(
          `${API_CONFIG.API_URL}/cobots/${reference}`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        setIpAddress(res.data.ipAddress);
        setError(null);
      } catch (err: any) {
        setError("Failed to fetch cobot details.");
      } finally {
        setFetching(false);
      }
    };
    fetchCobot();
  }, [reference, router]);

  const validateForm = () => {
    const validIp = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(ipAddress);
    setValidation({ ipAddress: validIp });
    return validIp;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setError("You must be logged in to update a cobot.");
        setLoading(false);
        return;
      }
      // Use POST to match your backend
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${reference}/ip`,
        { ipAddress },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      router.push("/cobots");
    } catch (err: any) {
      let errorMessage = "Failed to update IP address. Please try again.";
      if (err.response) {
        errorMessage = err.response.data.message || errorMessage;
        if (err.response.status === 401) {
          localStorage.removeItem("access_token");
          router.push("/auth/login");
          return;
        }
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-teal-500"></div>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <Link
          href="/cobots"
          className="inline-flex items-center text-teal-600 hover:text-teal-800 mb-6 group"
        >
          <ArrowLeft
            size={20}
            className="mr-2 group-hover:-translate-x-1 transition-transform"
          />
          <span>Back to Cobots</span>
        </Link>
        <div className="bg-white rounded-lg shadow-md overflow-hidden border border-gray-200">
          <div className="p-6 bg-teal-500 text-white">
            <h1 className="text-2xl font-bold">Update Cobot IP Address</h1>
            <div className="mt-1 text-sm opacity-80">
              Reference: <span className="font-mono">{reference}</span>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {error && (
              <div
                className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative"
                role="alert"
              >
                <span className="block sm:inline">{error}</span>
              </div>
            )}
            <div className="space-y-2">
              <label
                htmlFor="ipAddress"
                className="block text-gray-700 font-medium"
              >
                IP Address <span className="text-red-500">*</span>
              </label>
              <input
                id="ipAddress"
                type="text"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-colors ${
                  !validation.ipAddress ? "border-red-500" : "border-gray-300"
                }`}
                placeholder="e.g., 192.168.1.10"
              />
              {!validation.ipAddress && (
                <p className="text-red-500 text-sm mt-1">
                  Valid IP address is required
                </p>
              )}
            </div>
            <div className="flex justify-end pt-4">
              <Link
                href="/cobots"
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg mr-4 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="px-4 py-2 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition-colors flex items-center"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Updating...
                  </>
                ) : (
                  <>
                    <Save size={18} className="mr-2" />
                    Update IP
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </>
  );
};

export default UpdateCobotIp;
