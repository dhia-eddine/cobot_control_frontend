"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Clock, Droplet, FileDown, Package, PaintBucket, Timer } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { ErrorAlert } from "@/components/feedback/states";
import { TankBadge } from "@/components/glue/TankView";
import { ChartCard, Spark, StackedBars, TrendArea, type Series } from "@/components/kpi/charts";
import Report from "@/components/report/Report";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentUser } from "@/hooks/use-current-user";
import { tankState, type Glue } from "@/hooks/useGlue";
import { ACTIVITY, ACTIVITY_SOFT, formatDuration, isCompleted, isPaintJob, jobSeconds, NO_COLOR, NO_COLOR_GREY, RANGES, spraySeconds, summarize, type Bucket, type Range } from "@/lib/kpi";
import { glueName, withUsedColors, type GlueColor } from "@/lib/paint/colors";
import { formatVolume } from "@/lib/paint/deposit";
import type { Kpi } from "./types";

const ml = (v: number) => formatVolume(v / 1000);
const minutes = (v: number) => formatDuration(v * 60);

const glueSeries = (glues: GlueColor[]): Series<Bucket>[] =>
  [...glues, { color: NO_COLOR, name: "Colour not recorded" }].map((c) => ({
    key: c.color,
    name: c.name,
    color: c.color === NO_COLOR ? NO_COLOR_GREY : c.color,
    value: (b) => b.colors[c.color] ?? 0,
  }));
const TIME_SERIES: Series<Bucket>[] = [
  { key: "spraying", name: "Spraying", color: ACTIVITY, value: (b) => b.spraying },
  { key: "moving", name: "Moving without spraying", color: ACTIVITY_SOFT, value: (b) => b.moving },
];
const PARTS_SERIES: Series<Bucket>[] = [{ key: "parts", name: "Parts", color: ACTIVITY, value: (b) => b.parts }];
const PER_PART_SERIES: Series<Bucket>[] = [{ key: "perPart", name: "Glue per painted part", color: ACTIVITY, value: (b) => b.gluePerPart }];

export default function KpiMonitoring({ cobotReference, glue, onOpenGlue }: { cobotReference: string; glue: Glue; onOpenGlue: () => void }) {
  const [range, setRange] = useState<Range>("week");
  const [data, setData] = useState<Kpi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [report, setReport] = useState(false);
  const { user } = useCurrentUser();

  const load = useCallback(async () => {
    try {
      const r = await api.get<Kpi[]>(`/cobots/${cobotReference}/kpis`);
      const sorted = r.data.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
      setData(sorted);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Could not refresh the KPIs."));
    }
  }, [cobotReference]);

  // Always live: finished jobs show up within 10 s
  useEffect(() => {
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 10_000);
    return () => clearInterval(id);
  }, [load]);

  const s = useMemo(() => summarize(data ?? [], range), [data, range]);
  const names = glue.data?.names ?? [];
  const usedSeries = glueSeries(withUsedColors(names, s.jobs)).filter((c) => s.buckets.some((b) => c.value(b)));
  const previous = RANGES.find((r) => r.value === range)!.previous;
  const flow = s.now.sprayS > 0 ? `${formatVolume(s.now.glue / (s.now.sprayS / 60))}/min while spraying` : "No paint jobs yet";
  const perPart = (t: { partsS: number; parts: number }) => (t.parts ? t.partsS / t.parts : 0);
  const interrupted = s.now.jobs - s.now.parts;
  const recent = [...s.jobs].reverse();

  if (!data && !error) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading KPIs">
        <Skeleton className="h-9 w-80" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={range} onValueChange={(v) => setRange(v as Range)}>
          <TabsList aria-label="Period">
            {RANGES.map((r) => (
              <TabsTrigger key={r.value} value={r.value}>{r.label}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-3">
          {!error && (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-2 rounded-full bg-success motion-safe:animate-pulse" /> Updates by itself
            </span>
          )}
          {user?.role === "admin" && (
            <Button size="sm" variant="outline" onClick={() => setReport(true)}>
              <FileDown /> Export PDF
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon={<Package />} label="Parts" value={s.now.parts.toLocaleString()} note={interrupted ? `${interrupted} more stopped or failed` : "Every job ran to its end"} now={s.now.parts} before={s.before?.parts} previous={previous} trend={s.buckets.map((b) => b.parts)} />
        <StatTile icon={<Droplet />} label="Glue used" value={formatVolume(s.now.glue)} note={flow} now={s.now.glue} before={s.before?.glue} previous={previous} trend={s.buckets.map((b) => b.glue)} />
        <StatTile icon={<Clock />} label="Robot time" value={formatDuration(s.now.robotS)} note={`${formatDuration(s.now.sprayS)} spraying`} now={s.now.robotS} before={s.before?.robotS} previous={previous} trend={s.buckets.map((b) => b.spraying + b.moving)} />
        <StatTile icon={<Timer />} label="Average time per part" value={formatDuration(perPart(s.now))} note="Start to finish" now={perPart(s.now)} before={s.before ? perPart(s.before) : undefined} previous={previous} trend={s.buckets.map((b) => (b.jobs ? (b.spraying + b.moving) / b.jobs : 0))} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="Glue used by colour" description="Millilitres sprayed" legend={usedSeries} empty={!usedSeries.length && "No glue was sprayed in this period"}>
          <StackedBars data={s.buckets} series={usedSeries} format={ml} />
        </ChartCard>
        <GlueLevels glue={glue} onOpenGlue={onOpenGlue} />

        <ChartCard title="Robot time" description="Minutes of operation" legend={TIME_SERIES} empty={!s.now.jobs && "No jobs in this period"}>
          <StackedBars data={s.buckets} series={TIME_SERIES} format={minutes} />
        </ChartCard>
        <ChartCard title="Parts" description="Jobs that ran to their end" empty={!s.now.parts && "No parts were made in this period"}>
          <StackedBars data={s.buckets} series={PARTS_SERIES} whole format={(v) => v.toLocaleString()} />
        </ChartCard>
        <ChartCard title="Glue per part" description="Average millilitres per painted part" empty={!s.now.paintJobs && "No parts were painted in this period"}>
          <TrendArea data={s.buckets} series={PER_PART_SERIES} format={ml} />
        </ChartCard>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
          <div className="space-y-1">
            <CardTitle className="text-base">Recent jobs</CardTitle>
            <CardDescription>{s.now.jobs} in this period</CardDescription>
          </div>
          {recent.length > 6 && (
            <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : "Show all"}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No jobs in this period.</p>
          ) : (
            <div className="max-h-[28rem] overflow-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Started</TableHead>
                    <TableHead>Job</TableHead>
                    <TableHead>Glue</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Spraying</TableHead>
                    <TableHead className="pr-4 text-right">Robot time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(showAll ? recent : recent.slice(0, 6)).map((k) => (
                    <TableRow key={k.id}>
                      <TableCell className="whitespace-nowrap pl-4 font-medium">
                        {new Date(k.startDate).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <span className="max-w-56 truncate">{k.trajectoryName ?? <span className="text-muted-foreground">Not recorded</span>}</span>
                          {!isCompleted(k) && <Badge variant={k.outcome === "failed" ? "destructive" : "warning"}>{k.outcome === "failed" ? "Failed" : "Stopped"}</Badge>}
                        </span>
                        {k.startedBy && <span className="block text-xs text-muted-foreground">by {k.startedBy}</span>}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {isPaintJob(k) ? (
                          <span className="flex items-center gap-2">
                            <span className="size-3 shrink-0 rounded-full border border-black/15" style={{ background: k.glueColor ?? NO_COLOR_GREY }} />
                            {glueName(k.glueColor, names)}
                          </span>
                        ) : (
                          "None, movement only"
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{isPaintJob(k) ? formatVolume(k.quantityGlueUsed!) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{isPaintJob(k) ? formatDuration(spraySeconds(k)) : "—"}</TableCell>
                      <TableCell className="pr-4 text-right tabular-nums">{formatDuration(jobSeconds(k))}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {report && <Report jobs={data ?? []} glue={glue.data} cobotReference={cobotReference} onClose={() => setReport(false)} />}
    </div>
  );
}

function StatTile({ icon, label, value, note, now, before, previous, trend }: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note: string;
  now: number;
  before?: number;
  previous: string | null;
  trend: number[];
}) {
  const change = before ? Math.round(((now - before) / before) * 100) : null;
  const Arrow = !change ? ArrowRight : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span className="flex size-7 items-center justify-center rounded-lg bg-muted text-foreground [&_svg]:size-4">{icon}</span>
        {label}
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>
      <div className="mt-auto pt-4">
        <Spark values={trend} />
        {previous && (
          <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
            {change === null ? (
              `No data for ${previous}`
            ) : (
              <>
                <Arrow className="size-3.5" />
                <span className="font-medium text-foreground">{change > 0 ? "+" : ""}{change}%</span> vs {previous}
              </>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function GlueLevels({ glue, onOpenGlue }: { glue: Glue; onOpenGlue: () => void }) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="space-y-1 pb-3">
        <CardTitle className="text-base">Glue remaining</CardTitle>
        <CardDescription>Level of each tank now</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {!glue.data &&
          (glue.failed ? <p className="text-sm text-muted-foreground">The glue levels could not be loaded.</p> : <Skeleton className="h-48" />)}
        {glue.data?.tanks.map((t) => {
          const state = tankState(t);
          const pct = Math.round((t.remaining / t.capacity) * 100);
          return (
            <div key={t.color}>
              <div className="mb-1.5 flex items-center gap-2 text-sm">
                <span className="font-medium">{t.name}</span>
                {state !== "ok" && <TankBadge state={state} />}
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                  <span className="text-sm font-semibold text-foreground">{formatVolume(t.remaining)}</span> of {formatVolume(t.capacity)}
                </span>
              </div>
              <div role="meter" aria-label={`${t.name} level`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2.5 overflow-hidden rounded-full bg-muted ring-1 ring-inset ring-black/5">
                <div className="h-full rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] transition-[width] duration-700" style={{ width: `${pct}%`, background: t.color }} />
              </div>
            </div>
          );
        })}
        <Button variant="outline" size="sm" className="mt-auto w-full" onClick={onOpenGlue}>
          <PaintBucket /> Refill glue
        </Button>
      </CardContent>
    </Card>
  );
}
