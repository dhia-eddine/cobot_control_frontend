"use client";

import UsersManagementLayout from "./UsersManagementLayout";
import { useState, useEffect } from "react";
import {
  PlusCircle,
  Trash2,
  Edit,
  Search,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import axios from "axios";
import { useRouter } from "next/navigation";
import "../../globals.css";
import CreateUserModal from "@/components/users/CreateUserModal";
import EditUserModal from "@/components/users/EditUserModal";
import UserDetailsModal from "@/components/users/UserDetailsModal";
import { API_CONFIG } from "@/configs";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface PaginationResponse {
  data: User[];
  page: number;
  firstPage: number;
  lastPage: number;
  total: number;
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
  const [userDetailsModalOpen, setUserDetailsModalOpen] =
    useState<boolean>(false);

  // Pagination states
  const [page, setPage] = useState<number>(1);
  const [lastPage, setLastPage] = useState<number>(1);
  const [isMobile, setIsMobile] = useState<boolean>(false);

  // Responsive: Detect mobile device for pagination limit
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const limit = isMobile ? 4 : 8;

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      router.push("/login");
      return;
    }
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, page, limit]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await axios.get<PaginationResponse>(
        `${API_CONFIG.API_URL}/users?page=${page}&limit=${limit}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
        }
      );
      setUsers(response.data.data);
      setLastPage(response.data.lastPage);
      setError(null);
    } catch (err) {
      const errorResponse = (err as any)?.response;
      if (errorResponse?.status === 403) {
        router.push("/dashboard");
        return;
      }
      setError("Failed to fetch users. Please try again later.");
      setUsers([]);
      setLastPage(1);
      console.error("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this user?")) {
      try {
        await axios.delete(`${API_CONFIG.API_URL}/users/${id}`, {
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

  const openEditModal = (user: User) => {
    setCurrentUser(user);
    setEditModalOpen(true);
  };

  const openUserDetailsModal = (user: User) => {
    setCurrentUser(user);
    setUserDetailsModalOpen(true);
  };

  const resetForm = () => {
    setCurrentUser(null);
  };

  // For current page's serial number calculation
  const getSerialNumber = (index: number) => (page - 1) * limit + index + 1;

  // Local filtering for search (if you want server-side search, adjust fetch logic)
  const filteredUsers = users.filter(
    (user) =>
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handlePrev = () => setPage((prev) => Math.max(1, prev - 1));
  const handleNext = () => setPage((prev) => Math.min(lastPage, prev + 1));
  const handleGoToPage = (p: number) => setPage(p);

  // Pagination buttons logic: show at most 5 page buttons, centered on current
  const getPageNumbers = (): number[] => {
    const totalNumbers = 5;
    let start = Math.max(1, page - 2);
    let end = Math.min(lastPage, start + totalNumbers - 1);
    if (end - start < totalNumbers - 1) {
      start = Math.max(1, end - totalNumbers + 1);
    }
    const arr = [];
    for (let i = start; i <= end; i++) arr.push(i);
    return arr;
  };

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
                      className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                      style={{ width: 48 }}
                    >
                      #
                    </th>
                    <th className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Username
                    </th>
                    <th className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider hidden md:table-cell">
                      Email
                    </th>
                    <th className="px-3 md:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Role
                    </th>
                    <th className="px-3 md:px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredUsers.map((user, idx) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm text-gray-900 font-semibold">
                        {getSerialNumber(idx)}
                      </td>
                      <td
                        className="px-3 md:px-6 py-3 md:py-4 whitespace-nowrap text-xs md:text-sm font-medium text-gray-900 cursor-pointer hover:underline"
                        onClick={() => openUserDetailsModal(user)}
                        title="View details"
                        style={{ minWidth: 100 }}
                      >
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
                            onClick={() => openUserDetailsModal(user)}
                            className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-2 py-1 md:px-3 md:py-1.5 rounded flex items-center justify-center gap-1 transition-colors w-full md:w-auto text-xs"
                            title="View details"
                          >
                            <Eye size={14} />
                            <span className="hidden sm:inline">View</span>
                          </button>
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

        {/* Pagination */}
        {lastPage > 1 && (
          <div className="flex justify-center mt-8 mb-4">
            <nav className="inline-flex items-center space-x-2">
              <button
                onClick={handlePrev}
                disabled={page === 1}
                aria-label="Previous"
                className={`px-3 py-1 rounded-md border ${
                  page === 1
                    ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                    : "bg-white hover:bg-gray-100 text-gray-700"
                }`}
              >
                <ChevronLeft size={18} />
              </button>
              {getPageNumbers().map((p) => (
                <button
                  key={p}
                  onClick={() => handleGoToPage(p)}
                  className={`px-3 py-1 rounded-md border ${
                    p === page
                      ? "bg-teal-500 text-white"
                      : "bg-white hover:bg-gray-100 text-gray-700"
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick={handleNext}
                disabled={page === lastPage}
                aria-label="Next"
                className={`px-3 py-1 rounded-md border ${
                  page === lastPage
                    ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                    : "bg-white hover:bg-gray-100 text-gray-700"
                }`}
              >
                <ChevronRight size={18} />
              </button>
            </nav>
          </div>
        )}

        <CreateUserModal
          isOpen={createModalOpen}
          onClose={() => {
            setCreateModalOpen(false);
            resetForm();
          }}
          onUserCreated={fetchUsers}
        />

        <EditUserModal
          isOpen={editModalOpen}
          onClose={() => {
            setEditModalOpen(false);
            resetForm();
          }}
          currentUser={currentUser}
          onUserUpdated={fetchUsers}
        />

        <UserDetailsModal
          isOpen={userDetailsModalOpen}
          onClose={() => {
            setUserDetailsModalOpen(false);
            resetForm();
          }}
          user={currentUser}
        />
      </div>
    </UsersManagementLayout>
  );
};

export default UserManagement;
