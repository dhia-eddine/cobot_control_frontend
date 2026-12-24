"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import api, { errorMessage, errorStatus } from "@/app/services/api";
import { Boundary } from "@/components/feedback/Boundary";
import { ErrorAlert } from "@/components/feedback/states";
import { useRobots } from "@/components/shell/RobotsProvider";
import { WallMessage } from "@/components/feedback/WallMessage";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCobotSocket } from "@/hooks/useCobotSocket";
import { useIsWide } from "@/hooks/use-media";
import { tankState, useGlue } from "@/hooks/useGlue";
import { InTopBar } from "@/components/shell/TopBar";
import { useRoomSignal, Wall } from "@/components/shell/Room";
import { cn } from "@/lib/utils";
import ControlBar from "./ControlBar";
import StopAlarm from "./StopAlarm";
import GluePage from "./GluePage";
import Production from "./Production";
import { nextStep } from "./next-step";
import RunView from "./RunView";
import StateLine from "./StateLine";
import Trajectories from "./Trajectories";
import type { Cobot, Kpi, Trajectory } from "./types";
import { useRun } from "./useRun";
import { readTrajectory } from "@/lib/trajectory/read";

const TABS = ["control", "trajectories", "glue", "kpi"] as const;
type Tab = (typeof TABS)[number];

// They lie on the wall of the room, whatever its colour is
const TAB = "h-10 rounded-[4px] px-3 text-base font-bold text-room-ink outline-none ring-offset-0 transition-none hover:bg-room-ink/10 focus-visible:ring-room-ink data-[state=active]:bg-room-ink data-[state=active]:text-room";

export default function RobotPage() {
  const reference = useParams<{ reference: string }>().reference; // still URL-encoded: goes into addresses as it is
  const name = decodeURIComponent(reference);
  const url = `/cobots/${reference}`;

  const [cobot, setCobot] = useState<Cobot | null>(null);
  const [trajectories, setTrajectories] = useState<Trajectory[]>([]);
  const [tab, setTab] = useState<Tab>("control");
  const wide = useIsWide();
  const [error, setError] = useState<{ text: string; gone: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const glue = useGlue(reference);
  const glueAlerts = glue.data?.tanks.filter((t) => ["low", "empty"].includes(tankState(t))).length ?? 0;

  // Kept here and not in a tab: a job keeps its connection, and its Stop button, on every tab
  const robot = useCobotSocket(name, cobot?.ipAddress ?? null, glue.reload);
  const replace = (t: Trajectory) => setTrajectories((all) => all.map((x) => (x.id === t.id ? readTrajectory(t) : x)));
  const run = useRun({ robot, cobot, trajectories, tanks: glue.data?.tanks, onChanged: replace });
  const { select } = run;

  // Links such as /cobots/UR-10?tab=kpi, and ?load=12 after a trajectory was saved
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (TABS.includes(params.get("tab") as Tab)) setTab(params.get("tab") as Tab);
    if (Number(params.get("load"))) select(Number(params.get("load")));
  }, [select]);
  const open = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", next === "control" ? url : `${url}?tab=${next}`);
  };

  // The side menu hears of a change through the database, a moment after this page does
  const { reload: reloadMenu } = useRobots();
  useEffect(() => {
    const id = setTimeout(reloadMenu, 700);
    return () => clearTimeout(id);
  }, [robot.status, robot.external, robot.condition?.safetyMode, robot.condition?.robotMode, reloadMenu]);

  // The result of the last job is in the database, also when it ended while nobody was connected
  const [lastSaved, setLastSaved] = useState<Kpi | null>(null);
  const idle = run.connected && !robot.job;
  useEffect(() => {
    if (!idle) return;
    let cancelled = false;
    api
      .get<Kpi[]>(`${url}/kpis`, { params: { limit: 1 } })
      .then(({ data }) => !cancelled && setLastSaved(data[0] ?? null))
      .catch(() => undefined); // the page works without it
    return () => {
      cancelled = true;
    };
  }, [idle, url]);

  // The first picture of the arm comes a moment after the connection: until then, nothing is wrong
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    setWaited(false);
    if (!run.connected) return;
    const id = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(id);
  }, [run.connected]);
  const step = nextStep(cobot?.ipAddress ?? "", robot, run, waited);
  const { title, signal } = step;
  useRoomSignal(signal);
  useEffect(() => {
    document.title = `${title}: ${name}`;
    return () => {
      document.title = "Cobot Control";
    };
  }, [title, name]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [c, t] = await Promise.all([api.get<Cobot>(url), api.get<Trajectory[]>(`${url}/trajectories`)]);
        if (cancelled) return;
        setCobot(c.data);
        setTrajectories(t.data.map(readTrajectory));
        setError(null);
      } catch (err) {
        if (cancelled) return;
        console.warn("Error fetching the robot:", err);
        const gone = errorStatus(err) === 404;
        setError({ gone, text: gone ? "Somebody deleted this robot, or its name was typed wrong." : errorMessage(err, "Could not load this robot.") });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, attempt]);

  if (!cobot) {
    if (!error) return <WallMessage word="Loading" robot={name} busy />;
    return (
      <WallMessage
        word={error.gone ? "No such robot" : "No answer"}
        robot={name}
        actions={
          <>
            <Button size="lg" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/cobots">
                <ArrowLeft /> All robots
              </Link>
            </Button>
          </>
        }
      >
        {error.text}
      </WallMessage>
    );
  }

  const tabs = (
    <TabsList aria-label="This robot" className="h-auto justify-start gap-1 bg-transparent p-0">
      <TabsTrigger value="control" className={TAB}>Run</TabsTrigger>
      <TabsTrigger value="trajectories" className={TAB}>Trajectories</TabsTrigger>
      <TabsTrigger value="glue" className={TAB}>
        Glue
        {glueAlerts > 0 && <span className="rounded-[3px] bg-warning px-1.5 text-xs font-bold text-warning-foreground ring-1 ring-black/20">{glueAlerts} low</span>}
      </TabsTrigger>
      <TabsTrigger value="kpi" className={TAB}>Production</TabsTrigger>
    </TabsList>
  );
  const running = tab === "control";

  return (
    <Tabs value={tab} onValueChange={(v) => open(v as Tab)} data-room={signal} className={`${PAGE} flex flex-col`}>
      <h1 className="sr-only">{name}</h1>
      <Wall signal={signal} from={wide ? [46, 74] : [50, 60]} className="fixed -z-10" />
      <StopAlarm robot={robot} onStop={run.stop} />
      {wide ? <InTopBar>{tabs}</InTopBar> : <div className="overflow-x-auto px-3 pb-2 [scrollbar-width:none]">{tabs}</div>}
      {robot.error && <ErrorAlert message={robot.error} onDismiss={() => robot.setError(null)} className="relative z-20 mx-4 mb-2 w-auto bg-card text-base sm:mx-6" />}
      {robot.expired && (
        <p role="alert" className="relative z-20 bg-warning px-6 py-3 font-semibold text-warning-foreground">Your session has ended. Stop still works here. Sign in again to start jobs.</p>
      )}
      {!running && <StateLine step={step} robot={robot} run={run} />}

      <div className={cn("flex-1 text-foreground lg:min-h-0", !running && "bg-background lg:overflow-y-auto")}>
        <TabsContent value="control" className="mt-0 lg:h-full">
          <RunView cobot={cobot} robot={robot} run={run} step={step} lastSaved={lastSaved} onOpenGlue={() => open("glue")} />
        </TabsContent>
        <TabsContent value="trajectories" className="mt-0 lg:h-full">
          <Boundary>
            <Trajectories
              cobot={cobot}
              trajectories={trajectories}
              loadedId={run.selected?.id ?? null}
              canLoad={robot.status === "stopped"}
              onLoad={(id) => {
                select(id);
                open("control");
              }}
              onDeleted={(id) => setTrajectories((all) => all.filter((t) => t.id !== id))}
            />
          </Boundary>
        </TabsContent>
        <TabsContent value="glue" className="mt-0 lg:h-full">
          <Boundary>
            <GluePage glue={glue} trajectories={trajectories} cobotReference={reference} />
          </Boundary>
        </TabsContent>
        <TabsContent value="kpi" className="mt-0 p-4 sm:p-6">
          <Boundary>
            <Production cobotReference={reference} glue={glue} />
          </Boundary>
        </TabsContent>
      </div>

      <ControlBar reference={name} robot={robot} run={run} trajectories={trajectories} slim={!running} />
    </Tabs>
  );
}

/** Below the top bar and the strips of other robots that move. */
const PAGE = "relative min-h-[calc(100dvh-4rem-var(--moving,0px))] lg:h-[calc(100dvh-4rem-var(--moving,0px))] lg:min-h-0";
