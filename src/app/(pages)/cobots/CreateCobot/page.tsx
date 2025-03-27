"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import axios from "axios";

const CreateCobot = () => {
  const router = useRouter();
  const [reference, setReference] = useState("");
  const [ipAddress, setIpAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState({
    reference: true,
    ipAddress: true,
  });

  // Check if user is authenticated when component loads
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      // Redirect to login page if no token is found
      router.push("/auth/login");
    }
  }, [router]);

  const validateForm = () => {
    const newValidation = {
      reference: reference.trim() !== "",
      ipAddress: /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(ipAddress),
    };

    setValidation(newValidation);
    return newValidation.reference && newValidation.ipAddress;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Get token from localStorage
      const token = localStorage.getItem("access_token");

      if (!token) {
        setError("You must be logged in to create a cobot.");
        setLoading(false);
        return;
      }

      // Include the token in the request headers
      await axios.post(
        "http://localhost:3000/cobots",
        {
          reference,
          ipAddress,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      router.push("/");
    } catch (err: any) {
      // More detailed error handling
      let errorMessage = "Failed to create cobot. Please try again.";

      if (err.response) {
        // The request was made and the server responded with a status code
        // that falls out of the range of 2xx
        console.error("Error response:", err.response.data);
        errorMessage = err.response.data.message || errorMessage;

        // If unauthorized (401), redirect to login
        if (err.response.status === 401) {
          localStorage.removeItem("access_token");
          router.push("/auth/login");
          return;
        }
      }

      setError(errorMessage);
      console.error("Error creating cobot:", err);
    } finally {
      setLoading(false);
    }
  };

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
            <h1 className="text-2xl font-bold">Create New Cobot</h1>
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label
                  htmlFor="reference"
                  className="block text-gray-700 font-medium"
                >
                  Reference Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="reference"
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-colors ${
                    !validation.reference ? "border-red-500" : "border-gray-300"
                  }`}
                  placeholder="e.g., UR-10"
                />
                {!validation.reference && (
                  <p className="text-red-500 text-sm mt-1">
                    Reference name is required
                  </p>
                )}
              </div>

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
            </div>

            <div className="h-64 flex items-center justify-center border-2 border-dashed border-gray-300 rounded-lg bg-gray-50">
              <div className="text-center px-6 py-10">
                <svg
                  className="mx-auto h-12 w-12 text-gray-400"
                  stroke="currentColor"
                  fill="none"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-3.172-3.172a4 4 0 00-5.656 0L28 28M8 32l9.172-9.172a4 4 0 015.656 0L28 28m0 0l4 4m4-24h8m-4-4v8m-12 4h.02"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="flex justify-center text-sm text-gray-600 mt-2">
                  <label
                    htmlFor="file-upload"
                    className="relative cursor-pointer bg-white rounded-md font-medium text-teal-600 hover:text-teal-500 focus-within:outline-none"
                  >
                    <span>Upload an image</span>
                    <input
                      id="file-upload"
                      name="file-upload"
                      type="file"
                      className="sr-only"
                    />
                  </label>
                  <p className="pl-1">or drag and drop</p>
                </div>
                <p className="text-xs text-gray-500">
                  PNG, JPG, GIF up to 10MB
                </p>
              </div>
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
                    Creating...
                  </>
                ) : (
                  <>
                    <Save size={18} className="mr-2" />
                    Create Cobot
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

export default CreateCobot;
