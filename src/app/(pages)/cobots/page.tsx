"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  Gauge,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  Route,
  Sliders,
  Trash2,
} from "lucide-react";
import axios from "axios";
import cobot_img from "@/lib/images/cobot_img.png";
import { API_CONFIG } from "@/configs";
import { PageHeader } from "@/components/page-header";
import { PaginationBar } from "@/components/pagination-bar";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { buttonVariants } from "@/components/ui/button";

interface Cobot {
  reference: string;
  ipAddress: string;
}

interface PaginationResponse {
  data: Cobot[];
  page: number;
  firstPage: number;
  lastPage: number;
  total: number;
}

const CobotList = () => {
  const router = useRouter();
  const [cobots, setCobots] = useState<Cobot[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [lastPage, setLastPage] = useState<number>(1);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  // Responsive: fewer items per page on small screens
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const limit = isMobile ? 4 : 8;

  useEffect(() => {
    const fetchCobots = async () => {
      try {
        setLoading(true);
        const response = await axios.get<PaginationResponse>(
          `${API_CONFIG.API_URL}/cobots?page=${page}&limit=${limit}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            },
          }
        );
        setCobots(response.data.data);
        setLastPage(response.data.lastPage);
        setTotal(response.data.total);
        setError(null);
      } catch (err) {
        setError("Failed to fetch cobots. Please try again later.");
        setCobots([]);
        setLastPage(1);
        console.error("Error fetching cobots:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchCobots();
  }, [page, limit]);

  const handleDeleteCobot = async (reference: string) => {
    try {
      await axios.delete(`${API_CONFIG.API_URL}/cobots/${reference}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        },
      });
      setCobots((prev) => prev.filter((c) => c.reference !== reference));
      setTotal((t) => (t !== null ? t - 1 : t));
    } catch (err) {
      setError("Failed to delete cobot. Please try again.");
      console.error("Error deleting cobot:", err);
    } finally {
      setPendingDelete(null);
    }
  };

  const go = (reference: string, target: string) => {
    const ref = encodeURIComponent(reference);
    if (target === "create") router.push(`/cobots/${ref}/trajectories/create`);
    else if (target === "ip") router.push(`/cobots/${ref}/updateIp`);
    else router.push(`/cobots/${ref}?tab=${target}`);
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col">
      <PageHeader
        title="Cobots"
        description={
          total !== null
            ? `${total} robot${total === 1 ? "" : "s"} registered in your workspace.`
            : "Robots registered in your workspace."
        }
        actions={
          <Button asChild>
            <Link href="/cobots/CreateCobot">
              <Plus /> Add cobot
            </Link>
          </Button>
        }
      />

      {error && (
        <ErrorAlert
          message={error}
          onDismiss={() => setError(null)}
          className="mb-6"
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: limit }).map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <Skeleton className="h-36 rounded-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </Card>
          ))}
        </div>
      ) : cobots.length === 0 && !error ? (
        <EmptyState
          icon={<Bot />}
          title="No cobots yet"
          description="Register your first robot with its reference and IP address to start controlling it."
          action={
            <Button asChild>
              <Link href="/cobots/CreateCobot">
                <Plus /> Add cobot
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cobots.map((cobot) => (
            <Card
              key={cobot.reference}
              className="group relative overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <Link
                href={`/cobots/${encodeURIComponent(cobot.reference)}`}
                className="block focus-visible:outline-none"
              >
                <div className="relative flex h-36 items-center justify-center bg-gradient-to-b from-muted/80 to-muted/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cobot_img.src}
                    alt=""
                    className="h-28 w-28 object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="space-y-1 p-4 pr-12">
                  <h2 className="truncate font-semibold">{cobot.reference}</h2>
                  <p className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                    <Network className="size-3.5" />
                    {cobot.ipAddress}
                  </p>
                </div>
              </Link>

              <div className="absolute bottom-3.5 right-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Actions for ${cobot.reference}`}
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem
                      onSelect={() => go(cobot.reference, "control")}
                    >
                      <Sliders /> Control
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => go(cobot.reference, "kpi")}>
                      <Gauge /> KPI monitoring
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => go(cobot.reference, "create")}
                    >
                      <Route /> New trajectory
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => go(cobot.reference, "ip")}>
                      <Pencil /> Edit IP address
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setPendingDelete(cobot.reference)}
                    >
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </Card>
          ))}
        </div>
      )}

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the cobot and its configuration from the workspace.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => pendingDelete && handleDeleteCobot(pendingDelete)}
            >
              Delete cobot
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CobotList;
