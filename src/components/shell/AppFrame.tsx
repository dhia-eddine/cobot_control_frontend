"use client";
import { usePathname } from "next/navigation";
import SessionGuard from "@/components/session-guard";
import EmergencyAlarms from "@/components/shell/EmergencyAlarm";
import { RobotsProvider } from "@/components/shell/RobotsProvider";
import { RoomProvider } from "@/components/shell/Room";
import TopBar, { MovingRobots } from "@/components/shell/TopBar";

/** The frame around every page except the sign-in page. It stays while the pages change. */
export default function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/signin") return children;
  return (
    <SessionGuard>
      <RobotsProvider>
        <RoomProvider>
          <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-2 focus:top-2">
            Skip to the page
          </a>
          <TopBar />
          <EmergencyAlarms />
          <MovingRobots />
          <main id="main">{children}</main>
        </RoomProvider>
      </RobotsProvider>
    </SessionGuard>
  );
}
