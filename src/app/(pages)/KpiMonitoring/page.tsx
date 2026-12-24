"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bot, Clock, Droplet, Package, TriangleAlert } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/robot/RobotBadge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDuration } from "@/lib/kpi";
import { formatVolume } from "@/lib/paint/deposit";
import type { JobStatus } from "@/lib/robot-state";

interface FleetRow {
  reference: string;
  ipAddress: string;
  online: boolean;
  status: JobStatus | null;
  piecesToday: number;
  piecesWeek: number;
  interruptedWeek: number;
  /** Litres. */
  glueWeek: number;
  operatingSecondsWeek: number;
  lastJobAt: string | null;
}

/** Every robot on one page: what it is doing, and what it made in the last 7 days. */
export default function Production() {
  const [rows, setRows] = useState<FleetRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await api.get<FleetRow[]>("/kpis/fleet")).data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Could not load the production figures."));
    }
  }, []);
  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 10_000);
    return () => clearInterval(id);
  }, [load]);

  const sum = (value: (r: FleetRow) => number) => (rows ?? []).reduce((total, r) => total + value(r), 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Production" description="All robots: what they are doing now, and what they made in the last 7 days." />
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} className="mb-6" />}

      {!rows ? (
        !error && <Skeleton className="h-80 rounded-xl" />
      ) : rows.length === 0 ? (
        <EmptyState icon={<Bot />} title="No robots yet" description="Their production will show up here." />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile icon={<Package />} label="Parts today" value={sum((r) => r.piecesToday).toLocaleString()} />
            <Tile icon={<Package />} label="Parts in 7 days" value={sum((r) => r.piecesWeek).toLocaleString()} />
            <Tile icon={<Droplet />} label="Glue in 7 days" value={formatVolume(sum((r) => r.glueWeek))} />
            <Tile icon={<Clock />} label="Robot time in 7 days" value={formatDuration(sum((r) => r.operatingSecondsWeek))} />
          </div>
          <Card className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Robot</TableHead>
                  <TableHead>Now</TableHead>
                  <TableHead className="text-right">Today</TableHead>
                  <TableHead className="text-right">7 days</TableHead>
                  <TableHead className="text-right">Interrupted</TableHead>
                  <TableHead className="text-right">Glue</TableHead>
                  <TableHead className="text-right">Robot time</TableHead>
                  <TableHead className="pr-4 text-right">Last job</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.reference}>
                    <TableCell className="pl-4">
                      <Link href={`/cobots/${encodeURIComponent(r.reference)}?tab=kpi`} className="font-medium underline-offset-4 hover:underline">
                        {r.reference}
                      </Link>
                      <span className="block font-mono text-xs text-muted-foreground">{r.ipAddress}</span>
                    </TableCell>
                    <TableCell>
                      <StatusBadge online={r.online} status={r.status} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.piecesToday}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{r.piecesWeek}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.interruptedWeek > 0 ? (
                        <span className="inline-flex items-center gap-1 text-warning-foreground">
                          <TriangleAlert className="size-3.5" /> {r.interruptedWeek}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatVolume(r.glueWeek)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatDuration(r.operatingSecondsWeek)}</TableCell>
                    <TableCell className="whitespace-nowrap pr-4 text-right text-muted-foreground">
                      {r.lastJobAt ? new Date(r.lastJobAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "None yet"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </div>
      )}
    </div>
  );
}

function Tile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="flex size-7 items-center justify-center rounded-lg bg-muted text-foreground [&_svg]:size-4">{icon}</span>
        {label}
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight">{value}</div>
    </Card>
  );
}
