import { useState, useEffect } from "react";
import { jwtDecode } from "jwt-decode"; // You may need to install this package

interface DecodedToken {
  // Define the structure of your JWT token payload here
  role?: string;
  // Add other properties as needed
}

export function useAuth() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check if we're in the browser environment
    if (typeof window !== "undefined") {
      const checkAdminStatus = () => {
        try {
          const token = localStorage.getItem("access_token");

          if (!token) {
            setIsAdmin(false);
            return;
          }

          // If you're using a JWT token with a role claim
          try {
            const decoded = jwtDecode<DecodedToken>(token);
            setIsAdmin(decoded.role === "admin");
          } catch (e) {
            // Alternative approach: check from user API if the JWT decode doesn't work
            // This would require you to implement a function to get the user's role from your API
            const userRole = localStorage.getItem("user_role");
            setIsAdmin(userRole === "admin");
          }
        } catch (error) {
          console.error("Error checking admin status:", error);
          setIsAdmin(false);
        } finally {
          setIsLoading(false);
        }
      };

      checkAdminStatus();

      // Listen for storage changes to update the admin status if the token changes
      const handleStorageChange = (e: StorageEvent) => {
        if (e.key === "access_token" || e.key === "user_role") {
          checkAdminStatus();
        }
      };

      window.addEventListener("storage", handleStorageChange);
      return () => {
        window.removeEventListener("storage", handleStorageChange);
      };
    }
  }, []);

  return { isAdmin, isLoading };
}
