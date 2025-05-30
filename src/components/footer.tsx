"use client";

import React from "react";
import Image from "next/image";
import logo from "@/lib/images/logo.jpg";

const Footer = () => {
  return (
    <footer className="bg-white border-t border-gray-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex flex-col md:flex-row items-center justify-between space-y-4 md:space-y-0">
          <div className="flex items-center">
            <Image
              src={logo}
              alt="Enova Logo"
              width={120}
              height={40}
              className="h-10 w-auto object-contain"
              priority
              quality={95}
            />
          </div>
          <div className="flex flex-col md:flex-row items-center space-y-2 md:space-y-0 md:space-x-4 text-sm text-gray-600">
            <span>© 2025 Enova</span>
            <span className="hidden md:block">•</span>
            <span className="flex items-center">
              Made with <span className="text-red-500 mx-1">❤️</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
