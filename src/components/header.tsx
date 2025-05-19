"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useSelectedLayoutSegment, useRouter } from "next/navigation";
import useScroll from "@/hooks/use-scroll";
import { cn } from "@/lib/utils";
import logo from "@/lib/images/logo.jpg";
import { LogOut, User } from "lucide-react";
import UserDetailsModal from "@/components/users/UserDetailsModal";
import { jwtDecode } from "jwt-decode";
import { API_CONFIG } from "@/configs";
import { Icon } from "@iconify/react";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface DecodedToken {
  sub: number;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

const Header = () => {
  const scrolled = useScroll(5);
  const selectedLayout = useSelectedLayoutSegment();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<User | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);

  // Prevent background scroll when modal is open
  useEffect(() => {
    if (profileModalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [profileModalOpen]);

  useEffect(() => {
    const fetchUserProfile = async () => {
      setIsLoadingProfile(true);
      const token = localStorage.getItem("access_token");

      if (token) {
        try {
          const decodedToken = jwtDecode<DecodedToken>(token);
          const response = await fetch(
            `${API_CONFIG.API_URL}/users/${decodedToken.sub}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          let apiUser: any = null;
          if (response.ok) {
            apiUser = await response.json();
          }

          let normalizedRole: "admin" | "operator" =
            decodedToken.role === "admin" ? "admin" : "operator";

          setUserProfile({
            id: decodedToken.sub,
            name: apiUser && apiUser.name ? apiUser.name : "User",
            email: decodedToken.email,
            role: normalizedRole,
          });

          if (
            !response.ok &&
            (response.status === 401 || response.status === 403)
          ) {
            localStorage.removeItem("access_token");
          }
        } catch (error) {
          console.error("Failed to decode token or fetch user:", error);
          localStorage.removeItem("access_token");
          setUserProfile(null);
        }
      } else {
        setUserProfile(null);
      }
      setIsLoadingProfile(false);
    };

    fetchUserProfile();
  }, [router]);

  const getInitials = (name?: string, email?: string): string => {
    if (name && name !== "User") {
      const nameParts = name.split(" ");
      if (nameParts.length > 0 && nameParts[0]) {
        let initials = nameParts[0][0];
        if (
          nameParts.length > 1 &&
          nameParts[nameParts.length - 1] &&
          nameParts[nameParts.length - 1][0]
        ) {
          initials += nameParts[nameParts.length - 1][0];
        } else if (nameParts[0].length > 1) {
          initials += nameParts[0][1];
        }
        return initials.toUpperCase();
      }
    }
    if (email) {
      return email[0].toUpperCase();
    }
    return "?";
  };

  const userInitials = userProfile
    ? getInitials(userProfile.name, userProfile.email)
    : "?";

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSignOut = () => {
    localStorage.removeItem("access_token");
    setUserProfile(null);
    setDropdownOpen(false);
    router.push("/signin");
  };

  const handleProfileClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setDropdownOpen(false);
    setProfileModalOpen(true);
  };

  return (
    <div
      className={cn(
        `sticky inset-x-0 top-0 z-30 w-full transition-all border-b border-gray-200`,
        {
          "border-b border-gray-200 bg-white/75 backdrop-blur-lg": scrolled,
          "border-b border-gray-200 bg-white": selectedLayout,
        }
      )}
    >
      <div className="flex h-[47px] items-center justify-between px-4">
        <div className="flex items-center space-x-4">
          <Link
            href="/cobots"
            className="flex flex-row space-x-3 items-center justify-center md:hidden"
          >
            <img
              src={logo.src}
              alt="PFE Logo"
              className="h-10 w-auto object-contain"
            />
          </Link>
        </div>

        {isLoadingProfile ? (
          <div className="h-8 w-8 rounded-full bg-gray-300 animate-pulse"></div>
        ) : userProfile ? (
          <div className="relative hidden md:block" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="h-8 w-8 rounded-full bg-teal-500 text-white flex items-center justify-center text-center hover:bg-teal-600 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-300"
            >
              <span className="font-semibold text-sm">{userInitials}</span>
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 ring-1 ring-black ring-opacity-5 z-50">
                <button
                  className="flex items-center w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  onClick={handleProfileClick}
                >
                  <User size={16} className="mr-2" />
                  Your Profile
                </button>

                <Link
                  href="/cobots"
                  className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  onClick={() => setDropdownOpen(false)}
                >
                  <Icon icon="bi:robot" width={16} className="mr-2" />
                  Cobots
                </Link>

                <div className="border-t border-gray-100 my-1"></div>

                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                >
                  <LogOut size={16} className="mr-2" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link
            href="/signin"
            className="text-sm text-gray-700 hover:text-teal-600"
          >
            Sign In
          </Link>
        )}
      </div>
      {userProfile && (
        <UserDetailsModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
          user={userProfile}
          hideId={true}
        />
      )}
    </div>
  );
};

export default Header;
