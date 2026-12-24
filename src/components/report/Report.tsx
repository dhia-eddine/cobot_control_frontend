"use client";
import { useEffect, useMemo, useState } from "react";
import { addDays, endOfDay, format, startOfDay } from "date-fns";
import { FileDown, Loader2 } from "lucide-react";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";
import api, { errorMessage } from "@/app/services/api";
import { ErrorAlert } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GlueOverview } from "@/hooks/useGlue";
import logo from "@/lib/images/enova_logo.png";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const parse = (s: string) => (s ? new Date(`${s}T00:00`) : null);

async function logoDataUrl(): Promise<string | undefined> {
  try {
    const blob = await (await fetch(logo.src)).blob();
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  } catch {
    return undefined; // the report is still useful without it
  }
}

interface Props {
  glue: GlueOverview | null;
  cobotReference: string;
  onClose: () => void;
}

/** Loads every job first: the page behind it only has the period it shows. */
export default function Report(props: Props) {
  const [jobs, setJobs] = useState<Kpi[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .get<Kpi[]>(`/cobots/${props.cobotReference}/kpis`)
      .then(({ data }) => setJobs(data))
      .catch((err) => setError(errorMessage(err, "Could not load the jobs.")));
  }, [props.cobotReference]);
  if (jobs) return <ReportDialog {...props} jobs={jobs} />;
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export report</DialogTitle>
          <DialogDescription>{error ? "" : "Loading the jobs…"}</DialogDescription>
        </DialogHeader>
        {error && <ErrorAlert message={error} />}
      </DialogContent>
    </Dialog>
  );
}

/** Choose a period, see the PDF, download it. Works on the data of the moment in which it was opened. */
function ReportDialog({ jobs, glue: liveGlue, cobotReference, onClose }: Props & { jobs: Kpi[] }) {
  const [glue] = useState(liveGlue);
  const cobot = decodeURIComponent(cobotReference);
  const presets = useMemo(() => {
    const today = new Date();
    const first = jobs.length ? new Date(Math.min(...jobs.map((j) => new Date(j.startDate).getTime()))) : today;
    return [
      { label: "Today", from: iso(today) },
      { label: "7 days", from: iso(addDays(today, -6)) },
      { label: "30 days", from: iso(addDays(today, -29)) },
      { label: "Everything", from: iso(first) },
    ].map((p) => ({ ...p, to: iso(today) }));
  }, [jobs]);

  const [from, setFrom] = useState(presets[1].from);
  const [to, setTo] = useState(presets[1].to);
  const [withJobs, setWithJobs] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const start = parse(from), end = parse(to);
  const problem = !start || !end ? "Choose both dates." : start > end ? "The first date must be before the last one." : null;
  const count = start && end ? jobs.filter((j) => new Date(j.startDate) >= startOfDay(start) && new Date(j.startDate) <= endOfDay(end)).length : 0;

  useEffect(() => {
    setPdfUrl(null);
    setFailed(false);
    if (problem) return;
    let url: string | null = null;
    let cancelled = false;
    const id = setTimeout(async () => {
      try {
        const [{ buildReport }, image] = await Promise.all([import("@/lib/report"), logoDataUrl()]);
        if (cancelled) return;
        const pdf = buildReport({ cobot, jobs, glue, start: startOfDay(parse(from)!), end: endOfDay(parse(to)!), withJobs, logo: image });
        url = URL.createObjectURL(pdf.output("blob"));
        setPdfUrl(url);
      } catch (err) {
        console.warn("Error building the report:", err);
        if (!cancelled) setFailed(true);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(id);
      if (url) URL.revokeObjectURL(url);
    };
  }, [problem, cobot, jobs, glue, from, to, withJobs]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0 md:grid-cols-[18rem_1fr]">
        <div className="flex flex-col gap-6 p-6">
          <DialogHeader>
            <DialogTitle>Export report</DialogTitle>
            <DialogDescription>Production and glue use of {cobot}, as a PDF.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {presets.map((p) => {
                const on = p.from === from && p.to === to;
                return (
                  <Button
                    key={p.label}
                    type="button"
                    size="sm"
                    variant={on ? "default" : "outline"}
                    aria-pressed={on}
                    onClick={() => {
                      setFrom(p.from);
                      setTo(p.to);
                    }}
                  >
                    {p.label}
                  </Button>
                );
              })}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="report-from">From</Label>
              <Input id="report-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="report-to">To</Label>
              <Input id="report-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={withJobs} onChange={(e) => setWithJobs(e.target.checked)} />
            <span>
              List every job
              <span className="block text-xs text-muted-foreground">Adds a table after the first page</span>
            </span>
          </label>
          <div className="mt-auto space-y-3">
            {failed && <ErrorAlert message="The report could not be created." />}
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {problem ? <span className="text-destructive">{problem}</span> : count ? `${count} ${count === 1 ? "job" : "jobs"} in this period` : "No jobs in this period"}
            </p>
            {pdfUrl ? (
              <Button asChild className="w-full">
                <a href={pdfUrl} download={`Report_${cobot}_${from}_to_${to}.pdf`}>
                  <FileDown /> Download PDF
                </a>
              </Button>
            ) : (
              <Button className="w-full" disabled>
                {problem || failed ? <FileDown /> : <Loader2 className="animate-spin" />} Download PDF
              </Button>
            )}
          </div>
        </div>
        <div className="hidden h-[min(85vh,52rem)] flex-col border-l bg-muted md:flex">
          <div className="border-b bg-card px-5 py-3.5 text-sm font-bold">Preview</div>
          {pdfUrl ? (
            <iframe title="Report preview" src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`} className="min-h-0 w-full flex-1" />
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              {problem || failed ? "No preview" : <Loader2 className="animate-spin" aria-label="Creating the preview" />}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
