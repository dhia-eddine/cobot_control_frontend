import { Icon } from "@iconify/react";

import { SideNavItem } from "./app/types";

export const SIDENAV_ITEMS: SideNavItem[] = [
  {
    title: "Users",
    path: "/userManagement",
    icon: <Icon icon="lucide:user" width="24" height="24" />,
  },
  {
    title: "Cobots",
    path: "/cobots",
    icon: <Icon icon="bi:robot" width="24" height="24" />,
  },
  {
    title: "Projects",
    path: "/projects",
    icon: <Icon icon="lucide:folder" width="24" height="24" />,
    submenu: true,
    subMenuItems: [
      { title: "All", path: "/projects" },
      { title: "Web Design", path: "/projects/web-design" },
      { title: "Graphic Design", path: "/projects/graphic-design" },
    ],
  },

  {
    title: "Settings",
    path: "/settings",
    icon: <Icon icon="lucide:settings" width="24" height="24" />,
    submenu: true,
    subMenuItems: [
      { title: "Account", path: "/settings/account" },
      { title: "Privacy", path: "/settings/privacy" },
    ],
  },
  {
    title: "Help",
    path: "/help",
    icon: <Icon icon="lucide:help-circle" width="24" height="24" />,
  },
];
