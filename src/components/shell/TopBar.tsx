"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { Check, ChevronDown, LayoutGrid, LifeBuoy, LogOut, Menu as MenuIcon, Monitor, Moon, Plus, Sun, UserRound, Users } from "lucide-react";
import { Lamp } from "@/components/robot/Lamp";
import { Logo } from "@/components/shell/Logo";
import { useRobots } from "@/components/shell/RobotsProvider";
import { useRoom } from "@/components/shell/Room";
import StopRobot from "@/components/shell/StopRobot";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import UserDetailsModal from "@/components/users/UserDetailsModal";
import { useAuth } from "@/hooks/use-auth";
import { getInitials, useCurrentUser } from "@/hooks/use-current-user";
import { useTheme, type Theme } from "@/hooks/use-theme";
import { robotInPath } from "@/lib/known-robots";
import { isMoving, listed } from "@/lib/robot-state";
import { clearToken } from "@/lib/session";
import { cn } from "@/lib/utils";

/** Everything in the bar lies on the wall of the room, so it has the ink of the room. */
const ITEM = "flex h-10 items-center gap-2 rounded-[4px] px-3 text-sm font-semibold outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-room-ink data-[state=open]:bg-room-ink/10 [&_svg]:size-[18px] [&_svg]:shrink-0";

/** Puts something of a page into the top bar. */
export function InTopBar({ children }: { children: React.ReactNode }) {
  const { slot } = useRoom();
  return slot && createPortal(children, slot);
}

export default function TopBar() {
  const { signal, setSlot } = useRoom();
  const { isAdmin } = useAuth();
  const pathname = usePathname();
  return (
    <header data-room={signal ?? undefined} className={cn("sticky top-0 z-30 text-room-ink", signal ? "bg-room lg:bg-transparent" : "bg-background")}>
      <div className="flex h-16 items-center gap-1 px-3 sm:px-5">
        <Link href="/cobots" className="mr-2 shrink-0 rounded-[3px] p-1 outline-none focus-visible:ring-2 focus-visible:ring-room-ink sm:mr-3" aria-label="Enova Robotics, all robots">
          <Logo small className="h-9 sm:h-10" />
        </Link>
        <RobotPicker />
        <div ref={setSlot} className="ml-2 hidden min-w-0 flex-1 lg:block" />
        <nav aria-label="Main" className="ml-auto flex items-center max-lg:hidden">
          {isAdmin && (
            <Link href="/userManagement" aria-current={pathname === "/userManagement" ? "page" : undefined} className={cn(ITEM, pathname === "/userManagement" && "underline decoration-2 underline-offset-8")}>
              Users
            </Link>
          )}
          <Link href="/help" aria-current={pathname === "/help" ? "page" : undefined} className={cn(ITEM, pathname === "/help" && "underline decoration-2 underline-offset-8")}>
            Help
          </Link>
        </nav>
        <Account />
      </div>
    </header>
  );
}

/** Which robot this is about, and the way to every other one. */
function RobotPicker() {
  const { robots, remembered } = useRobots();
  const { isAdmin } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const here = robotInPath(pathname);
  const go = (reference: string) => router.push(`/cobots/${encodeURIComponent(reference)}`);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(ITEM, "min-w-0 text-base font-bold")}>
        <span className="truncate">{here ?? "Robots"}</span>
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuItem onSelect={() => router.push("/cobots")}>
          <LayoutGrid /> All robots
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {(robots ?? []).map((r) => {
          const { signal, title } = listed(r);
          return (
            <DropdownMenuItem key={r.reference} onSelect={() => go(r.reference)} className="py-2.5">
              <Lamp signal={signal} className="mx-0.5" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{r.reference}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {title}
                  {isMoving(r) && !!r.live?.job?.point && `, point ${r.live.job.point} of ${r.live.job.count}`}
                </span>
              </span>
              {r.reference === here && <Check />}
            </DropdownMenuItem>
          );
        })}
        {remembered.map(({ reference }) => (
          <DropdownMenuItem key={reference} onSelect={() => go(reference)} className="py-2.5">
            <Lamp signal="off" className="mx-0.5" />
            <span className="min-w-0">
              <span className="block truncate font-bold">{reference}</span>
              <span className="block text-xs text-muted-foreground">State unknown</span>
            </span>
          </DropdownMenuItem>
        ))}
        {isAdmin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push("/cobots/CreateCobot")}>
              <Plus /> Add a robot
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const THEMES: { value: Theme; label: string; icon: React.ReactNode }[] = [
  { value: "light", label: "Light", icon: <Sun /> },
  { value: "dark", label: "Dark", icon: <Moon /> },
  { value: "system", label: "Like this computer", icon: <Monitor /> },
];

function Account() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const { isAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const [profile, setProfile] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const moving = useRobots().robots?.filter(isMoving).map((r) => r.reference) ?? [];
  if (!user) return null;
  const signOut = () => {
    clearToken();
    router.push("/signin");
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(ITEM, "ml-1 px-1.5 max-lg:ml-auto")} aria-label="Menu and your account">
          <span className="flex size-8 items-center justify-center rounded-[3px] bg-room-ink text-xs font-bold text-room">{getInitials(user.name, user.email)}</span>
          <MenuIcon className="lg:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>
            <span className="block truncate">{user.name}</span>
            <span className="block text-xs font-normal text-muted-foreground">{user.role === "admin" ? "Administrator" : "Operator"}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <div className="lg:hidden">
            {isAdmin && (
              <DropdownMenuItem onSelect={() => router.push("/userManagement")}>
                <Users /> Users
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => router.push("/help")}>
              <LifeBuoy /> Help
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </div>
          <div role="group" aria-label="Appearance" className="grid grid-cols-3 gap-1 p-1">
            {THEMES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTheme(t.value)}
                aria-pressed={theme === t.value}
                className={cn("flex h-16 flex-col items-center justify-center gap-1 rounded-[3px] px-1 text-center text-xs font-semibold leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0", theme === t.value ? "bg-foreground text-background" : "hover:bg-accent")}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setProfile(true)}>
            <UserRound /> Profile and password
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => (moving.length ? setLeaving(true) : signOut())}>
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={leaving} onOpenChange={setLeaving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{moving.join(", ") || "The robot"} is still at work</AlertDialogTitle>
            <AlertDialogDescription>The job goes on when you sign out, but this screen cannot stop it until somebody signs in again.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay signed in</AlertDialogCancel>
            <AlertDialogAction onClick={signOut}>Sign out</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <UserDetailsModal isOpen={profile} onClose={() => setProfile(false)} user={user} own />
    </>
  );
}

const MOVING = { run: "bg-run text-white", pause: "bg-pause text-warning-foreground", off: "hatched bg-card text-foreground" };

/** Whatever moves has its Stop on every page, except on its own, where the desk has a larger one. */
export function MovingRobots() {
  const { robots, remembered, controlled, reload } = useRobots();
  const overview = usePathname() === "/cobots"; // every robot has its own room there, with a Stop in it
  const moving = [
    ...(overview ? [] : robots ?? []).filter(isMoving).map((r) => ({ reference: r.reference, ...listed(r), job: r.live?.job })),
    ...remembered.map((r) => ({ reference: r.reference, signal: "off" as const, title: r.moving ? "was moving, state unknown" : "state unknown", job: null })),
  ].filter((r) => r.reference !== controlled);
  const height = moving.length;
  useEffect(() => {
    document.documentElement.style.setProperty("--moving", `${height * 4}rem`);
  }, [height]);
  if (!moving.length) return null;
  return (
    <ul aria-label="Robots at work" className="pointer-events-auto sticky top-16 z-[55]">
      {moving.map((r) => (
        <li key={r.reference} className={cn("flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 sm:px-5", MOVING[r.signal as keyof typeof MOVING] ?? MOVING.run)}>
          <Link href={`/cobots/${encodeURIComponent(r.reference)}`} className="min-w-0 flex-1 truncate text-lg font-bold underline-offset-4 outline-none hover:underline focus-visible:underline">
            <span className="type-wide font-extrabold">{r.reference}</span> <span className="font-medium">{r.title.toLowerCase()}</span>
            {r.job && (
              <span className="font-medium max-sm:hidden">
                : {r.job.name ?? "unnamed job"}
                {!!r.job.point && `, point ${r.job.point} of ${r.job.count}`}
              </span>
            )}
          </Link>
          <StopRobot reference={r.reference} onStopped={reload} className="ring-2 ring-white" />
        </li>
      ))}
    </ul>
  );
}
