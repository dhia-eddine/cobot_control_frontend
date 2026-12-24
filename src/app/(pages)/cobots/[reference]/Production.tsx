"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FileDown } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { ErrorAlert } from "@/components/feedback/states";
import { ChartCard, StackedBars, type Series } from "@/components/kpi/charts";
import JobTape from "@/components/kpi/JobTape";
import Report from "@/components/report/Report";
import { Button } from "@/components/ui/button";
import { Choice } from "@/components/ui/choice";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import type { Glue } from "@/hooks/useGlue";
import { formatDuration, isCompleted, isPaintJob, jobSeconds, neededSince, NO_COLOR, NO_COLOR_GREY, outcomeOf, OUTCOMES, RANGES, summarize, type Bucket, type Range } from "@/lib/kpi";
import { glueName, withUsedColors, type GlueColor } from "@/lib/paint/colors";
import { formatVolume } from "@/lib/paint/deposit";
import { daysBetween } from "@/lib/tape";
import { cn } from "@/lib/utils";
import type { Kpi } from "./types";

const ml = (v: number) => formatVolume(v / 1000);
const JOBS: Series<Bucket>[] = [
  { key: "parts", name: "Painted parts", color: "hsl(var(--foreground))", value: (b) => b.parts },
  { key: "movements", name: "Movements without glue", color: "color-mix(in srgb, hsl(var(--muted-foreground)) 45%, hsl(var(--card)))", value: (b) => b.movements },
];
const glueSeries = (glues: GlueColor[]): Series<Bucket>[] =>
  [...glues, { color: NO_COLOR, name: "Colour not recorded" }].map((c) => ({
    key: c.color,
    name: c.name,
    color: c.color === NO_COLOR ? NO_COLOR_GREY : c.color,
    value: (b) => b.colors[c.color] ?? 0,
  }));

/** Longer periods would give a tape nobody can read. */
const TAPE_DAYS = 31;
const ROWS = 12;

export default function Production({ cobotReference, glue }: { cobotReference: string; glue: Glue }) {
  const [range, setRange] = useState<Range>("week");
  const [data, setData] = useState<Kpi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [only, setOnly] = useState<"all" | "interrupted">("all");
  const [showAll, setShowAll] = useState(false);
  const [report, setReport] = useState(false);
  const { isAdmin } = useAuth();

  const load = useCallback(async () => {
    try {
      const from = neededSince(range)?.toISOString();
      setData((await api.get<Kpi[]>(`/cobots/${cobotReference}/kpis`, { params: { from } })).data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Could not refresh the figures."));
    }
  }, [cobotReference, range]);

  // Finished jobs show up within 10 s; long periods are large and hardly change
  useEffect(() => {
    load();
    const every = range === "year" || range === "all" ? 60_000 : 10_000;
    const id = setInterval(() => document.visibilityState === "visible" && load(), every);
    return () => clearInterval(id);
  }, [load, range]);

  const s = useMemo(() => summarize(data ?? [], range), [data, range]);
  const names = glue.data?.names ?? [];
  const usedSeries = glueSeries(withUsedColors(names, s.jobs)).filter((c) => s.buckets.some((b) => c.value(b)));
  const previous = RANGES.find((r) => r.value === range)!.previous;
  const interrupted = s.now.jobs - s.now.completed;
  const perPart = (t: { partsS: number; parts: number }) => (t.parts ? t.partsS / t.parts : 0);
  const rows = [...s.jobs].reverse().filter((k) => only === "all" || !isCompleted(k));

  if (!data && !error) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading the figures">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-32" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[96rem] space-y-10 pb-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Choice label="Period" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r.value, label: r.label }))} />
          {isAdmin && (
            <Button variant="outline" onClick={() => setReport(true)}>
              <FileDown /> Export PDF
            </Button>
          )}
        </div>
        <dl className="mt-4 grid items-end gap-x-14 gap-y-8 lg:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col">
            <dt className="order-2 text-xl font-bold">jobs finished</dt>
            <dd className="type-wide order-1 -ml-[0.05em] text-[clamp(7rem,19vw,17rem)] font-extrabold leading-[0.8] tracking-[-0.05em] tabular-nums">{s.now.completed.toLocaleString()}</dd>
            <dd className="order-3 mt-1 text-muted-foreground">{comparison(s.now.completed, s.before?.completed, previous)}</dd>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-7 border-t-2 border-foreground pt-5">
            <Figure label="parts painted" value={s.now.parts.toLocaleString()} note={s.now.parts ? `${formatDuration(perPart(s.now))} and ${formatVolume(s.now.partsGlue / s.now.parts)} each` : "None in this period"} />
            <Figure label="did not finish" value={interrupted.toLocaleString()} note={s.now.jobs ? `${Math.round((interrupted / s.now.jobs) * 100)}% of ${s.now.jobs} jobs` : "No jobs"} alarm={interrupted > 0} />
            <Figure label="arm at work" value={formatDuration(s.now.robotS)} note={`${formatDuration(s.now.sprayS)} of it spraying`} />
            <Figure label="glue used" value={formatVolume(s.now.glue)} note={s.now.sprayS > 0 ? `${formatVolume(s.now.glue / (s.now.sprayS / 60))} per minute of spraying` : "No paint jobs"} />
          </div>
        </dl>
      </div>

      {daysBetween(s.start, s.end) <= TAPE_DAYS && (
        <section className="rounded-[4px] bg-card p-5 sm:p-7">
          <h2 className="type-wide text-2xl font-extrabold">When the robot worked</h2>
          <p className="mb-5 mt-1 text-muted-foreground">Every block is a job. The gaps are when the arm stood still.</p>
          <JobTape jobs={s.jobs} from={s.start} to={s.end} />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Finished jobs" description="How many ran to their end" legend={JOBS} empty={!s.now.completed && "No job was finished in this period"}>
          <StackedBars data={s.buckets} series={JOBS} whole format={(v) => v.toLocaleString()} />
        </ChartCard>
        <ChartCard title="Glue" description="Millilitres sprayed" legend={usedSeries} empty={!usedSeries.length && "No glue was sprayed in this period"}>
          <StackedBars data={s.buckets} series={usedSeries} format={ml} />
        </ChartCard>
      </div>

      <section className="rounded-[4px] bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-7 sm:pt-7">
          <h2 className="type-wide text-2xl font-extrabold">Jobs</h2>
          <Choice label="Which jobs" value={only} onChange={setOnly} options={[{ value: "all", label: `All ${s.now.jobs}` }, { value: "interrupted", label: `Did not finish ${interrupted}` }]} />
        </div>
        {rows.length === 0 ? (
          <p className="border-t px-5 py-10 text-center text-muted-foreground">{only === "all" ? "No jobs in this period." : "Every job in this period ran to its end."}</p>
        ) : (
          <div className="border-t">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5 sm:pl-7">Started</TableHead>
                  <TableHead>Job</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Glue</TableHead>
                  <TableHead className="pr-5 text-right sm:pr-7">Took</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(showAll ? rows : rows.slice(0, ROWS)).map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="whitespace-nowrap pl-5 tabular-nums sm:pl-7">{new Date(k.startDate).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</TableCell>
                    <TableCell className="min-w-48">
                      <span className="font-bold">{k.trajectoryName ?? `Job ${k.id}`}</span>
                      {k.startedBy && <span className="block text-muted-foreground">started by {k.startedBy}</span>}
                    </TableCell>
                    <TableCell className={cn("font-semibold", OUTCOMES[outcomeOf(k)].look)}>{OUTCOMES[outcomeOf(k)].text}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {isPaintJob(k) ? (
                        <span className="flex items-center gap-2">
                          <span className="size-3 shrink-0 rounded-full ring-1 ring-inset ring-foreground/25" style={{ background: k.glueColor ?? NO_COLOR_GREY }} />
                          <span className="tabular-nums">{formatVolume(k.quantityGlueUsed!)}</span>
                          <span className="text-muted-foreground">{glueName(k.glueColor, names)}</span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap pr-5 text-right tabular-nums sm:pr-7">{formatDuration(jobSeconds(k))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {rows.length > ROWS && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="w-full border-t py-4 font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                {showAll ? "Show fewer" : `Show all ${rows.length}`}
              </button>
            )}
          </div>
        )}
      </section>

      {report && <Report glue={glue.data} cobotReference={cobotReference} onClose={() => setReport(false)} />}
    </div>
  );
}

/** The change against the period before, when that is known. */
function comparison(now: number, before: number | undefined, previous: string | null): string {
  if (!previous) return "";
  if (!before) return `None in ${previous}`;
  const change = Math.round(((now - before) / before) * 100);
  return change ? `${Math.abs(change)}% ${change > 0 ? "more" : "fewer"} than in ${previous}` : `As many as in ${previous}`;
}

function Figure({ label, value, note, alarm }: { label: string; value: string; note: string; alarm?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="order-2 mt-1 font-bold">{label}</dt>
      <dd className={cn("type-wide order-1 text-[clamp(1.7rem,3vw,3.25rem)] font-extrabold leading-none tabular-nums", alarm && "text-warning-strong")}>{value}</dd>
      <dd className="order-3 text-sm text-muted-foreground">{note}</dd>
    </div>
  );
}
