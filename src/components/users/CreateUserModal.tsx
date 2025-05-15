import React, { useState } from "react";
import { PlusCircle } from "lucide-react";
import axios from "axios";
import { API_CONFIG } from "@/configs";

interface CreateUserDto {
  name: string;
  email: string;
  password: string;
  role: "admin" | "operator";
}

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: () => void;
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  isOpen,
  onClose,
  onUserCreated,
}) => {
  const [formData, setFormData] = useState<CreateUserDto>({
    name: "",
    email: "",
    password: "",
    role: "operator",
  });
  const [error, setError] = useState<string | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
    if (name === "email") setError(null); // reset error on email change
  };

  // Async email existence check
  const checkEmailExists = async (email: string) => {
    try {
      setCheckingEmail(true);
      const resp = await axios.get(
        `${API_CONFIG.API_URL}/users/check-email?email=${encodeURIComponent(
          email
        )}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setCheckingEmail(false);
      return resp.data.exists;
    } catch (err) {
      setCheckingEmail(false);
      return false; // If error, assume not exists for now
    }
  };

  const handleCreateUser = async () => {
    try {
      setError(null);
      // Email format check
      if (!emailRegex.test(formData.email)) {
        setError("Please enter a valid email address.");
        return;
      }

      // Email existence check
      const exists = await checkEmailExists(formData.email);
      if (exists) {
        setError("This email already exists. Please use a different email.");
        return;
      }

      const endpoint =
        formData.role === "admin"
          ? `${API_CONFIG.API_URL}/auth/admin/sign-up`
          : `${API_CONFIG.API_URL}/auth/sign-up`;

      const response = await axios.post(
        endpoint,
        {
          name: formData.name,
          email: formData.email,
          password: formData.password,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );

      if (!response.data || !response.data.id) {
        throw new Error("User creation failed - invalid response data");
      }

      let newUser = response.data;

      if (formData.role === "admin") {
        const updateResponse = await axios.post(
          `${API_CONFIG.API_URL}/users/${newUser.id}/role`,
          { role: "admin" },
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        newUser = updateResponse.data;
      } else {
        const userResponse = await axios.get(
          `${API_CONFIG.API_URL}/users/${newUser.id}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        newUser = userResponse.data;
      }

      onUserCreated();
      onClose();
    } catch (err) {
      const errorMessage =
        (err as any)?.response?.data?.message ||
        (err as Error).message ||
        "Failed to create user. Please try again.";

      setError(errorMessage);
      console.error("Error creating user:", err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl p-4 md:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl md:text-2xl font-bold mb-4 md:mb-6 text-gray-800">
          Add New User
        </h2>
        <div className="space-y-4">
          <div>
            <label className="block text-gray-700 mb-1 md:mb-2 text-sm md:text-base">
              Username
            </label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm md:text-base"
              required
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-1 md:mb-2 text-sm md:text-base">
              Email
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm md:text-base"
              required
              onBlur={async (e) => {
                // Validate format and check existence on blur
                if (e.target.value && emailRegex.test(e.target.value)) {
                  const exists = await checkEmailExists(e.target.value);
                  if (exists) setError("This email already exists.");
                }
              }}
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-1 md:mb-2 text-sm md:text-base">
              Password
            </label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm md:text-base"
              required
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-1 md:mb-2 text-sm md:text-base">
              User Type
            </label>
            <select
              name="role"
              value={formData.role}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm md:text-base"
            >
              <option value="admin">Admin</option>
              <option value="operator">Operator</option>
            </select>
          </div>
          {error && <div className="text-red-600 text-sm mt-2">{error}</div>}
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onClose}
            className="px-3 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 transition-colors text-sm md:text-base"
          >
            Cancel
          </button>
          <button
            onClick={handleCreateUser}
            disabled={!!error || checkingEmail}
            className="px-3 py-2 bg-teal-500 rounded-md text-white hover:bg-teal-600 transition-colors text-sm md:text-base"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
};
export default CreateUserModal;
