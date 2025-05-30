import { Icon } from "@iconify/react";
import { SideNavItem } from "./app/types";

// The base navigation items without the conditional Users item
export const BASE_SIDENAV_ITEMS: SideNavItem[] = [
  {
    title: "Cobots",
    path: "/cobots",
    icon: <Icon icon="bi:robot" width="24" height="24" />,
  },

  /* {
    title: "Settings",
    path: "/settings",
    icon: <Icon icon="lucide:settings" width="24" height="24" />,
    submenu: true,
    subMenuItems: [
      { title: "Account", path: "/settings/account" },
      { title: "Privacy", path: "/settings/privacy" },
    ],
  },*/
  {
    title: "Help",
    path: "/help",
    icon: <Icon icon="lucide:help-circle" width="24" height="24" />,
  },
];

// Users navigation item to be conditionally added
export const USERS_NAV_ITEM: SideNavItem = {
  title: "Users",
  path: "/userManagement",
  icon: <Icon icon="lucide:users" width="24" height="24" />,
};
