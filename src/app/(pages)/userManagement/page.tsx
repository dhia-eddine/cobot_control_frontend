"use client";

import UsersManagementLayout from "./UsersManagementLayout";
import { useState, useEffect } from "react";
import { PlusCircle, Trash2, Edit, Search } from "lucide-react";
import axios from "axios";
import { useRouter } from "next/navigation";
import "../../globals.css";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface CreateUserDto {
  name: string;
  email: string;
  password: string;
  role: "admin" | "operator";
}

const UserManagement = () => {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Form states
  const [formData, setFormData] = useState<CreateUserDto>({
    name: "",
    email: "",
    password: "",
    role: "operator",
  });

  useEffect(() => {
    // Check if user has token and fetch users
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.push("/login");
      return;
    }

    fetchUsers();
  }, [router]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await axios.get("http://localhost:3000/users", {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        },
      });
      setUsers(response.data);
      setError(null);
    } catch (err) {
      const errorResponse = (err as any)?.response;

      // If 403 Forbidden, the user likely doesn't have admin rights
      if (errorResponse?.status === 403) {
        router.push("/dashboard");
        return;
      }

      setError("Failed to fetch users. Please try again later.");
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this user?")) {
      try {
        await axios.delete(`http://localhost:3000/users/${id}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        });
        setUsers(users.filter((user) => user.id !== id));
      } catch (err) {
        setError("Failed to delete user. Please try again.");
        console.error("Error deleting user:", err);
      }
    }
  };

  const handleCreateUser = async () => {
    try {
      setError(null);

      // First create the user using the correct endpoint
      const response = await axios.post(
        "http://localhost:3000/auth/sign-up",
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

      // Check if the response contains user data
      if (!response.data || !response.data.id) {
        throw new Error("User creation failed - invalid response data");
      }

      // Get the new user data
      let newUser = response.data;

      // If the role is admin, we need to update it after creation
      if (formData.role === "admin") {
        const updateResponse = await axios.patch(
          `http://localhost:3000/users/${newUser.id}/role`,
          { role: "admin" },
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );

        // Update newUser with the response data that includes the updated role
        newUser = updateResponse.data;
      } else {
        // Ensure the user data includes the role field
        // Fetch the complete user data to ensure we have all fields
        const userResponse = await axios.get(
          `http://localhost:3000/users/${newUser.id}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );

        newUser = userResponse.data;
      }

      // Add the new user to the list
      setUsers([...users, newUser]);
      setCreateModalOpen(false);
      resetForm();

      // Refresh the user list to ensure data consistency
      fetchUsers();
    } catch (err) {
      const errorMessage =
        (err as any)?.response?.data?.message ||
        (err as Error).message ||
        "Failed to create user. Please try again.";

      setError(errorMessage);
      console.error("Error creating user:", err);
    }
  };

  const handleUpdateUser = async () => {
    if (!currentUser) return;

    try {
      setError(null);

      // Update user basic details
      const updateData = {
        name: formData.name,
        email: formData.email,
        ...(formData.password ? { password: formData.password } : {}),
      };

      const response = await axios.patch(
        `http://localhost:3000/users/${currentUser.id}`,
        updateData,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );

      let updatedUser = response.data;

      // Update role if changed
      if (formData.role !== currentUser.role) {
        const roleResponse = await axios.patch(
          `http://localhost:3000/users/${currentUser.id}/role`,
          { role: formData.role },
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        updatedUser = roleResponse.data;
      }

      // Update the users array
      setUsers(
        users.map((user) => (user.id === currentUser.id ? updatedUser : user))
      );

      setEditModalOpen(false);
      resetForm();
    } catch (err) {
      const errorMessage =
        (err as any)?.response?.data?.message ||
        "Failed to update user. Please try again.";

      setError(errorMessage);
      console.error("Error updating user:", err);
    }
  };

  const openEditModal = (user: User) => {
    setCurrentUser(user);
    setFormData({
      name: user.name,
      email: user.email,
      password: "",
      role: user.role,
    });
    setEditModalOpen(true);
  };

  const resetForm = () => {
    setFormData({
      name: "",
      email: "",
      password: "",
      role: "operator",
    });
    setCurrentUser(null);
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };

  const filteredUsers = users.filter(
    (user) =>
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <UsersManagementLayout>
      <div className="py-4 md:py-8 px-4 md:px-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 md:mb-8 gap-4">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-800">
            Users Management
          </h1>
          <button
            onClick={() => setCreateModalOpen(true)}
            className="bg-teal-500 hover:bg-teal-600 text-white px-3 py-2 md:px-4 md:py-2 rounded-lg flex items-center gap-2 transition-colors text-sm md:text-base w-full md:w-auto justify-center"
          >
            <PlusCircle size={18} />
            <span>Add User</span>
          </button>
        </div>

        {error && (
          <div
            className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative mb-6"
            role="alert"
          >
            <span className="block sm:inline">{error}</span>
            <button
              className="absolute top-0 bottom-0 right-0 px-4 py-3"
              onClick={() => setError(null)}
            >
              <span className="text-red-500">×</span>
            </button>
          </div>
        )}

        <div className="mb-6">
          <div className="relative">
            <input
              type="text"
              placeholder="Search user"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 md:py-3 pl-10 md:pl-12 rounded-lg bg-gray-100 border border-gray-300 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm md:text-base"
            />
            <Search
              className="absolute left-3 top-2.5 md:top-3.5 text-gray-400"
              size={18}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-500"></div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th
                      scope="col"
                      className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      ID
                    </th>
                    <th
                      scope="col"
                      className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      Username
                    </th>
                    <th
                      scope="col"
                      className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden md:table-cell"
                    >
                      Email
                    </th>
                    <th
                      scope="col"
                      className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      Role
                    </th>
                    <th
                      scope="col"
                      className="px-3 md:px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-900">
                        {user.id}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-gray-900">
                        {user.name}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500 hidden md:table-cell">
                        {user.email}
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-500 capitalize">
                        <span
                          className={`px-2 py-1 rounded-full text-xs ${
                            user.role === "admin"
                              ? "bg-purple-100 text-purple-800"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-center">
                        <div className="flex flex-col md:flex-row items-center gap-2 justify-center">
                          <button
                            onClick={() => openEditModal(user)}
                            className="bg-green-500 hover:bg-green-600 text-white px-2 py-1 md:px-3 md:py-1.5 rounded flex items-center justify-center gap-1 transition-colors w-full md:w-auto text-xs"
                          >
                            <Edit size={14} />
                            <span className="hidden sm:inline">Edit</span>
                          </button>
                          <button
                            onClick={() => handleDeleteUser(user.id)}
                            className="bg-red-500 hover:bg-red-600 text-white px-2 py-1 md:px-3 md:py-1.5 rounded flex items-center justify-center gap-1 transition-colors w-full md:w-auto text-xs"
                          >
                            <Trash2 size={14} />
                            <span className="hidden sm:inline">Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {filteredUsers.length === 0 && (
                <div className="flex flex-col items-center justify-center py-10 bg-gray-50">
                  <p className="text-gray-500 mb-4 text-sm md:text-base">
                    No users found
                  </p>
                  <button
                    onClick={() => setCreateModalOpen(true)}
                    className="bg-teal-500 hover:bg-teal-600 text-white px-3 py-2 rounded-lg flex items-center gap-2 transition-colors text-sm"
                  >
                    <PlusCircle size={16} />
                    <span>Add User</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Create User Modal */}
        {createModalOpen && (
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
              </div>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => {
                    setCreateModalOpen(false);
                    resetForm();
                  }}
                  className="px-3 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 transition-colors text-sm md:text-base"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateUser}
                  className="px-3 py-2 bg-teal-500 rounded-md text-white hover:bg-teal-600 transition-colors text-sm md:text-base"
                >
                  Add User
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Edit User Modal */}
        {editModalOpen && (
          <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl p-4 md:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
              <h2 className="text-xl md:text-2xl font-bold mb-4 md:mb-6 text-gray-800">
                Edit User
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
                  onClick={() => {
                    setEditModalOpen(false);
                    resetForm();
                  }}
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
        )}
      </div>
    </UsersManagementLayout>
  );
};

export default UserManagement;
