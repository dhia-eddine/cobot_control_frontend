"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bot, ChevronRight, LogOut, Menu, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { BrandLogo, NavLinks } from "@/components/app-sidebar";
import UserDetailsModal from "@/components/users/UserDetailsModal";
import { getInitials, useCurrentUser } from "@/hooks/use-current-user";
import { clearToken } from "@/lib/session";

const SEGMENT_LABELS: Record<string, string> = {
  cobots: "Cobots",
  help: "Help",
  userManagement: "Users",
  KpiMonitoring: "Production",
  CreateCobot: "New cobot",
  updateIp: "Edit IP address",
  trajectories: "Trajectories",
  create: "New",
  edit: "Edit",
};

function Breadcrumbs() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1.5 text-sm"
    >
      {segments.map((segment, i) => {
        const href = "/" + segments.slice(0, i + 1).join("/");
        const label = SEGMENT_LABELS[segment] ?? decodeURIComponent(segment);
        const last = i === segments.length - 1;
        // "trajectories" has no index page of its own
        const linkable = !last && segment !== "trajectories" && segments[i - 1] !== "trajectories";
        return (
          <React.Fragment key={href}>
            {i > 0 && (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60" />
            )}
            {linkable ? (
              <Link
                href={href}
                className="truncate text-muted-foreground transition-colors hover:text-foreground"
              >
                {label}
              </Link>
            ) : (
              <span
                className={
                  last
                    ? "truncate font-medium text-foreground"
                    : "truncate text-muted-foreground"
                }
              >
                {label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export default function AppHeader() {
  const router = useRouter();
  const { user, isLoading } = useCurrentUser();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const handleSignOut = () => {
    clearToken();
    setMobileOpen(false);
    router.push("/signin");
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:px-6">
      <Button
        variant="ghost"
        size="icon-sm"
        className="md:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
      >
        <Menu />
      </Button>

      <div className="min-w-0 flex-1">
        <Breadcrumbs />
      </div>

      {isLoading ? (
        <Skeleton className="h-8 w-8 rounded-full" />
      ) : user ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className="rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label="Account menu"
            >
              <Avatar>
                <AvatarFallback className="bg-primary/10 text-primary">
                  {getInitials(user.name, user.email)}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
              <User /> Your profile
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push("/cobots")}>
              <Bot /> Cobots
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={handleSignOut}>
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button asChild variant="outline" size="sm">
          <Link href="/signin">Sign in</Link>
        </Button>
      )}

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-72 flex-col p-0">
          <div className="flex h-14 items-center border-b px-5">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SheetDescription className="sr-only">
              Main navigation menu
            </SheetDescription>
            <BrandLogo />
          </div>
          <div className="flex-1 px-3 py-4">
            <NavLinks onNavigate={() => setMobileOpen(false)} />
          </div>
          {user && (
            <div className="border-t p-3">
              <Button
                variant="ghost"
                className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={handleSignOut}
              >
                <LogOut /> Sign out
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {user && (
        <UserDetailsModal
          isOpen={profileOpen}
          onClose={() => setProfileOpen(false)}
          user={user}
          own
        />
      )}
    </header>
  );
}
