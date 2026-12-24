import { ReactNode } from "react";
import AppSidebar from "@/components/app-sidebar";
import AppHeader from "@/components/app-header";
import { TooltipProvider } from "@/components/ui/tooltip";
import SessionGuard from "@/components/session-guard";

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="min-h-screen bg-muted/40">
        <AppSidebar />
        <div className="flex min-h-screen flex-col md:pl-16 lg:pl-52">
          <AppHeader />
          <main className="flex-1 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
            <SessionGuard>{children}</SessionGuard>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
