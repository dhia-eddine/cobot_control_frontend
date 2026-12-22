"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BASE_SIDENAV_ITEMS, USERS_NAV_ITEM } from "@/constants";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import logo from "@/lib/images/logo.jpg";

export function useNavItems() {
  const { isAdmin, isLoading } = useAuth();
  return React.useMemo(() => {
    if (!isLoading && isAdmin) return [...BASE_SIDENAV_ITEMS, USERS_NAV_ITEM];
    return BASE_SIDENAV_ITEMS;
  }, [isAdmin, isLoading]);
}

/**
 * `rail`: on md screens the links shrink to icons only (with a tooltip),
 * and show their labels again from lg up.
 */
export function NavLinks({
  onNavigate,
  rail = false,
}: {
  onNavigate?: () => void;
  rail?: boolean;
}) {
  const pathname = usePathname();
  const items = useNavItems();

  return (
    <nav className="grid gap-1">
      {items.map((item) => {
        const active =
          pathname === item.path || pathname.startsWith(item.path + "/");
        const link = (
          <Link
            key={item.path}
            href={item.path}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
              rail && "md:justify-center md:px-0 lg:justify-start lg:px-3",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
            )}
          >
            <span
              className={cn(
                "transition-colors",
                active
                  ? "text-primary"
                  : "text-muted-foreground group-hover:text-foreground"
              )}
            >
              {item.icon}
            </span>
            <span className={cn(rail && "md:sr-only lg:not-sr-only")}>
              {item.title}
            </span>
          </Link>
        );
        if (!rail) return link;
        return (
          <Tooltip key={item.path}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right" className="lg:hidden">
              {item.title}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

export function BrandLogo({ className }: { className?: string }) {
  return (
    <Link href="/cobots" className={cn("flex items-center", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo.src} alt="Enova" className="h-8 w-auto object-contain" />
    </Link>
  );
}

export default function AppSidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col border-r border-sidebar-border bg-sidebar md:flex lg:w-52">
      <div className="flex h-14 items-center justify-center border-b border-sidebar-border px-2 lg:justify-start lg:px-4">
        <Link href="/cobots" aria-label="Cobots" className="flex items-center">
          {/* Icon-only crop of the logo on the narrow rail, full logo from lg up. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logo.src}
            alt="Enova"
            className="h-8 w-8 object-cover object-left lg:w-auto lg:object-contain"
          />
        </Link>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-4 lg:px-3">
        <p className="hidden px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground lg:block">
          Workspace
        </p>
        <NavLinks rail />
      </div>
      <div className="hidden border-t border-sidebar-border px-4 py-3 text-[11px] text-muted-foreground lg:block">
        Cobot Control · © {new Date().getFullYear()} Enova
      </div>
    </aside>
  );
}
