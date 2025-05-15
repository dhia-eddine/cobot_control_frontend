import React from "react";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface UserDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
}

const UserDetailsModal: React.FC<UserDetailsModalProps> = ({
  isOpen,
  onClose,
  user,
}) => {
  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl p-4 md:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4 md:mb-6">
          <h2 className="text-xl md:text-2xl font-bold text-gray-800">
            User Details
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-xl"
            aria-label="Close"
          >
            &times;
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <span className="block font-semibold text-gray-700">ID:</span>
            <span className="text-gray-900">{user.id}</span>
          </div>
          <div>
            <span className="block font-semibold text-gray-700">Name:</span>
            <span className="text-gray-900">{user.name}</span>
          </div>
          <div>
            <span className="block font-semibold text-gray-700">Email:</span>
            <span className="text-gray-900">{user.email}</span>
          </div>
          <div>
            <span className="block font-semibold text-gray-700">Role:</span>
            <span
              className={`px-2 py-1 rounded-full text-xs ${
                user.role === "admin"
                  ? "bg-purple-100 text-purple-800"
                  : "bg-blue-100 text-blue-800"
              }`}
            >
              {user.role}
            </span>
          </div>
        </div>
        <div className="flex justify-end mt-6">
          <button
            onClick={onClose}
            className="px-3 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 transition-colors text-sm md:text-base"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default UserDetailsModal;
