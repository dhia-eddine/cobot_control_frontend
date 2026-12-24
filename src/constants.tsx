import { Bot, Gauge, LifeBuoy, Users } from "lucide-react";
import { SideNavItem } from "./app/types";

// The base navigation items without the conditional Users item
export const BASE_SIDENAV_ITEMS: SideNavItem[] = [
  {
    title: "Cobots",
    path: "/cobots",
    icon: <Bot />,
  },
  {
    title: "Production",
    path: "/KpiMonitoring",
    icon: <Gauge />,
  },
  {
    title: "Help",
    path: "/help",
    icon: <LifeBuoy />,
  },
];

// Users navigation item, only shown to admins
export const USERS_NAV_ITEM: SideNavItem = {
  title: "Users",
  path: "/userManagement",
  icon: <Users />,
};
