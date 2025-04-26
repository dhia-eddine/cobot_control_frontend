import React, { useState, useEffect } from "react";
import axios from "axios";
import { API_CONFIG } from "@/configs";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface EditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  onUserUpdated: () => void;
}

interface UpdateUserDto {
  name: string;
  email: string;
  password?: string;
  role: "admin" | "operator";
}

export const EditUserModal: React.FC<EditUserModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUserUpdated,
}) => {
  const [formData, setFormData] = useState<UpdateUserDto>({
    name: "",
    email: "",
    password: "",
    role: "operator",
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setFormData({
        name: currentUser.name,
        email: currentUser.email,
        password: "",
        role: currentUser.role,
      });
    }
  }, [currentUser]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };

  const handleUpdateUser = async () => {
    if (!currentUser) return;

    try {
      setError(null);

      const updateData = {
        name: formData.name,
        email: formData.email,
        ...(formData.password ? { password: formData.password } : {}),
      };

      const response = await axios.post(
        `${API_CONFIG.API_URL}/users/${currentUser.id}`,
        updateData,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );

      let updatedUser = response.data;

      if (formData.role !== currentUser.role) {
        const roleResponse = await axios.post(
          `${API_CONFIG.API_URL}/users/${currentUser.id}/role`,
          { role: formData.role },
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        updatedUser = roleResponse.data;
      }

      onUserUpdated();
      onClose();
    } catch (err) {
      const errorMessage =
        (err as any)?.response?.data?.message ||
        "Failed to update user. Please try again.";

      setError(errorMessage);
      console.error("Error updating user:", err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl p-4 md:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <h2 className="text-xl md:text-2xl font-bold mb-4 md:mb-6 text-gray-800">
          Edit User
        </h2>
        <div className="space-y-4">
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
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-1 md:mb-2 text-sm md:text-base">
              Password (Leave empty to keep current)
            </label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm md:text-base"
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
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onClose}
            className="px-3 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 transition-colors text-sm md:text-base"
          >
            Cancel
          </button>
          <button
            onClick={handleUpdateUser}
            className="px-3 py-2 bg-teal-500 rounded-md text-white hover:bg-teal-600 transition-colors text-sm md:text-base"
          >
            Update User
          </button>
        </div>
      </div>
    </div>
  );
};
export default EditUserModal;
