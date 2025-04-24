"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BASE_SIDENAV_ITEMS, USERS_NAV_ITEM } from "@/constants";
import { SideNavItem } from "@/app/types";
import { Icon } from "@iconify/react";
import logo from "@/lib/images/logo.jpg";
import { useAuth } from "@/hooks/use-auth";

const SideNav = () => {
  const { isAdmin, isLoading } = useAuth();

  // Dynamically build the navigation items based on user role
  const SIDENAV_ITEMS = React.useMemo(() => {
    if (isLoading) return BASE_SIDENAV_ITEMS; // Use base items while loading

    if (isAdmin) {
      // Insert Users as the first item
      return [USERS_NAV_ITEM, ...BASE_SIDENAV_ITEMS];
    }

    return BASE_SIDENAV_ITEMS;
  }, [isAdmin, isLoading]);

  return (
    <div className="md:w-60 bg-white h-screen flex-1 fixed border-r border-zinc-200 hidden md:flex">
      <div className="flex flex-col space-y-6 w-full">
        <Link
          href="/cobots"
          className="flex flex-row items-center justify-center md:justify-start md:px-6 border-b border-zinc-200 h-16 w-full"
        >
          <div className="w-44 h-auto py-2">
            <img
              src={logo.src}
              alt="PFE Logo"
              className="w-full h-auto object-contain"
            />
          </div>
        </Link>

        <div className="flex flex-col space-y-2 md:px-6 ">
          {SIDENAV_ITEMS.map((item, idx) => {
            return <MenuItem key={idx} item={item} />;
          })}
        </div>
      </div>
    </div>
  );
};

export default SideNav;

const MenuItem = ({ item }: { item: SideNavItem }) => {
  const pathname = usePathname();
  const [subMenuOpen, setSubMenuOpen] = useState(false);
  const toggleSubMenu = () => {
    setSubMenuOpen(!subMenuOpen);
  };

  return (
    <div className="">
      {item.submenu ? (
        <>
          <button
            onClick={toggleSubMenu}
            className={`flex flex-row items-center p-2 rounded-lg hover-bg-zinc-100 w-full justify-between hover:bg-zinc-100 ${
              pathname.includes(item.path) ? "bg-zinc-100" : ""
            }`}
          >
            <div className="flex flex-row space-x-4 items-center">
              {item.icon}
              <span className="font-semibold text-xl flex">{item.title}</span>
            </div>

            <div className={`${subMenuOpen ? "rotate-180" : ""} flex`}>
              <Icon icon="lucide:chevron-down" width="24" height="24" />
            </div>
          </button>

          {subMenuOpen && (
            <div className="my-2 ml-12 flex flex-col space-y-4">
              {item.subMenuItems?.map((subItem, idx) => {
                return (
                  <Link
                    key={idx}
                    href={subItem.path}
                    className={`${
                      subItem.path === pathname ? "font-bold" : ""
                    }`}
                  >
                    <span>{subItem.title}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <Link
          href={item.path}
          className={`flex flex-row space-x-4 items-center p-2 rounded-lg hover:bg-zinc-100 ${
            item.path === pathname ? "bg-zinc-100" : ""
          }`}
        >
          {item.icon}
          <span className="font-semibold text-xl flex">{item.title}</span>
        </Link>
      )}
    </div>
  );
};
