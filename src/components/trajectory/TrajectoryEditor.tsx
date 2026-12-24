"use client";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Copy, Pencil, Save, SprayCan, WandSparkles } from "lucide-react";
import type { Trajectory } from "@/app/(pages)/cobots/[reference]/types";
import api, { errorMessage } from "@/app/services/api";
import Checks from "@/components/editor/Checks";
import EditorStage from "@/components/editor/EditorStage";
import { PatternPanel, PointList, PointsPanel } from "@/components/editor/PathPanels";
import { useWork, type Mode } from "@/components/editor/useWork";
import { ErrorAlert } from "@/components/feedback/states";
import { useRoomSignal, Wall } from "@/components/shell/Room";
import { InTopBar } from "@/components/shell/TopBar";
import type { Insets } from "@/components/stage/engine";
import type { StageHandle, StageHud } from "@/components/stage/Stage";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useMedia } from "@/hooks/use-media";
import { cn } from "@/lib/utils";
import PaintPanel from "./PaintPanel";
import Transport from "./Transport";

const WAYS: { value: Mode; label: React.ReactNode }[] = [
  { value: "pattern", label: <><WandSparkles /> Shape</> },
  { value: "custom", label: <><Pencil /> Points</> },
  { value: "paint", label: <><SprayCan /> Paint</> },
];
// Paper on the left and on the right, the player at the bottom
const WIDE: Insets = { top: 96, right: 336, bottom: 164, left: 408 };
const NARROW: Insets = { top: 60, right: 0, bottom: 48, left: 0 };

/** Makes a trajectory, or changes the one given as `initial`. */
export default function TrajectoryEditor({ initial }: { initial?: Trajectory }) {
  const router = useRouter();
  const reference = useParams<{ reference: string }>().reference; // still URL-encoded
  const work = useWork(reference, initial);
  const { name, mode, errors, points, unfinished } = work;
  const wide = useMedia("(min-width: 1280px)"); // room for paper on both sides
  const stage = useRef<StageHandle>(null);
  const [hud, setHud] = useState<StageHud | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useRoomSignal("ready");
  useEffect(() => {
    document.title = `${name || "New trajectory"} · Cobot Control`;
  }, [name]);

  const canSave = name.trim().length > 0 && points.length > 0 && !errors.length && !saving;
  const save = async (asCopy = false) => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      const url = `/cobots/${reference}/trajectories`;
      const body = work.toSave(asCopy);
      const { data } = initial && !asCopy ? await api.patch<Trajectory>(`${url}/${initial.id}`, body) : await api.post<Trajectory>(`${url}/create`, body);
      unfinished.clear();
      router.push(`/cobots/${reference}?load=${data.id}`); // ready to run on the robot's page
    } catch (err) {
      console.warn("Error saving trajectory:", err);
      setError(errorMessage(err, "Could not save the trajectory. Try again."));
      setSaving(false);
    }
  };

  const head = (
    <div className="flex items-center gap-2 max-xl:flex-wrap max-xl:px-3 max-xl:pb-3">
      <Link href={initial ? `/cobots/${reference}?tab=trajectories` : `/cobots/${reference}`} aria-label="Back to the robot" className="flex size-10 shrink-0 items-center justify-center rounded-[4px] outline-none hover:bg-room-ink/10 focus-visible:ring-2 focus-visible:ring-room-ink">
        <ArrowLeft className="size-5" />
      </Link>
      <h1 className="sr-only">{initial ? "Edit trajectory" : "New trajectory"} for {decodeURIComponent(reference)}</h1>
      {/* The name is the title: it is edited in place */}
      <input
        id="trajectory-name"
        aria-label="Name"
        value={name}
        placeholder="Name this trajectory"
        maxLength={120}
        onChange={(e) => work.setName(e.target.value)}
        className="type-wide h-12 min-w-40 flex-1 rounded-[4px] bg-transparent px-2 text-2xl font-extrabold outline-none placeholder:text-room-ink/50 hover:bg-room-ink/5 focus-visible:bg-room-ink/5 focus-visible:ring-2 focus-visible:ring-room-ink"
      />
      <div className="flex gap-2 max-xl:w-full max-xl:[&>*]:flex-1">
        {initial && (
          <Button variant="outline" size="lg" className="text-foreground" onClick={() => save(true)} disabled={!canSave} title="Keeps the original and saves this as a new trajectory">
            <Copy /> Save as copy
          </Button>
        )}
        <Button onClick={() => save()} disabled={!canSave} size="lg" title={errors.length ? "The checks say what is wrong" : undefined}>
          <Save /> {saving ? "Saving…" : initial ? "Save changes" : "Save"}
        </Button>
      </div>
    </div>
  );

  const player = (
    <Transport
      hud={hud}
      stage={stage}
      points={points}
      spray={mode === "paint" ? work.paintPlan.spray : undefined}
      color={work.gun.color}
      waiting={points.length < 2 ? (mode === "paint" ? "Draw on the part first" : "Needs two points") : errors.length ? "The arm cannot do this yet" : null}
      className="w-full"
    />
  );

  return (
    <div className="relative flex flex-col xl:h-[calc(100dvh-4rem-var(--moving,0px))]">
      <Wall signal="ready" from={[52, 60]} className="fixed -z-10" />
      {wide ? <InTopBar>{head}</InTopBar> : head}

      {(error || unfinished.found) && (
        <div className="relative z-20 space-y-2 px-3 pb-3 xl:absolute xl:left-[25.5rem] xl:right-[21.5rem] xl:top-4 xl:z-30 xl:px-0">
          {error && <ErrorAlert message={error} onDismiss={() => setError(null)} className="bg-card" />}
          {unfinished.found && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[4px] bg-stage p-4 text-stage-foreground">
              <p className="min-w-0 flex-1 basis-64 font-semibold">
                You left “{unfinished.found.value.name || "a trajectory without a name"}” unfinished on {new Date(unfinished.found.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.
              </p>
              <div className="flex gap-2">
                <Button className="bg-white text-stage hover:bg-white/85" onClick={() => work.restore(unfinished.found!.value)}>Continue with it</Button>
                <Button variant="ghost" className="hover:bg-white/10 hover:text-white" onClick={unfinished.discard}>Throw it away</Button>
              </div>
            </div>
          )}
        </div>
      )}

      <EditorStage work={work} stage={stage} insets={wide ? WIDE : NARROW} onHud={setHud} className="relative h-[58dvh] min-h-96 xl:absolute xl:inset-x-0 xl:bottom-0 xl:top-0 xl:h-auto" />
      {!wide && <div className="p-3">{player}</div>}
      {wide && <div className="absolute bottom-5 left-[25.5rem] right-[21.5rem] z-10">{player}</div>}

      <Checks work={work} hud={hud} className="xl:absolute xl:bottom-auto xl:right-5 xl:top-1 xl:z-10 xl:max-h-[calc(100%-1.5rem)] xl:w-[19.5rem] xl:overflow-y-auto xl:rounded-[4px]" />
      <div className={cn("divide-y bg-card text-card-foreground max-xl:border-t xl:absolute xl:bottom-5 xl:left-5 xl:top-1 xl:z-10 xl:w-[23.5rem] xl:overflow-y-auto xl:rounded-[4px]")}>
        <div className="sticky top-0 z-10 bg-card p-3 max-xl:static">
          <Segmented label="How to make it" value={mode} onChange={work.setMode} options={WAYS} className="[&>button]:min-h-11 [&>button]:text-base" />
        </div>
        {mode === "paint" ? (
          <PaintPanel
            part={work.part}
            onPart={work.setPart}
            gun={work.gun}
            onGun={work.setGun}
            strokeCount={work.strokes.filter((s) => s.length > 1).length}
            blocked={work.blocked}
            onAuto={work.cover}
            onPlace={work.placeInReach}
            tanks={work.tanks}
            glueHref={`/cobots/${reference}?tab=glue`}
          />
        ) : mode === "pattern" ? (
          <PatternPanel work={work} />
        ) : (
          <PointsPanel work={work} />
        )}
        <PointList work={work} />
      </div>
    </div>
  );
}
