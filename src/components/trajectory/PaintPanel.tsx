"use client";
import React from "react";
import Link from "next/link";
import { Cog, Container, Crosshair, Disc3, PanelTop, RectangleHorizontal, Sparkles, SquareDashedBottom, Target } from "lucide-react";
import NumberField from "./NumberField";
import { Button } from "@/components/ui/button";
import { defaultPlace, faceLabel, FACES, facesRobot, facingRobot, PARTS, type Face, type PartConfig, type PartKind } from "@/lib/paint/parts";
import { recommendedFlow, spotDiameter, type GunConfig } from "@/lib/paint/plan";
import type { GlueTank } from "@/hooks/useGlue";
import { glueName, SUGGESTED_COLORS } from "@/lib/paint/colors";
import { PanelSection as Section } from "@/components/editor/PathPanels";
import { Segmented, Tile } from "@/components/ui/segmented";
import { formatVolume } from "@/lib/paint/deposit";
import { cn } from "@/lib/utils";

const ICONS: Record<PartKind, React.ReactNode> = {
  gear: <Cog size={20} />,
  plate: <RectangleHorizontal size={20} />,
  flange: <Disc3 size={20} />,
  bracket: <SquareDashedBottom size={20} />,
  pipe: <Container size={20} />,
  housing: <PanelTop size={20} />,
};

interface Props {
  part: PartConfig;
  onPart: (p: PartConfig) => void;
  gun: GunConfig;
  onGun: (g: GunConfig) => void;
  strokeCount: number;
  /** Sides with lines on them that the arm cannot paint where the part is now. */
  blocked: Face[];
  onAuto: (faces: Face[]) => void;
  /** Moves the part to the nearest place the arm can reach. False when there is none. */
  onPlace: () => boolean;
  /** The user's glues; undefined until they are loaded. */
  tanks?: GlueTank[];
  /** Where glues are created. */
  glueHref: string;
}

export default function PaintPanel({ part, onPart, gun, onGun, strokeCount, blocked, onAuto, onPlace, tanks, glueHref }: Props) {
  const toRobot = facesRobot(part);
  const tank = tanks?.find((t) => t.color === gun.color);
  // A saved job may use a glue that was deleted since: keep showing it
  const list = tanks ?? SUGGESTED_COLORS;
  const choices = list.some((c) => c.color === gun.color) ? list : [...list, { color: gun.color, name: glueName(gun.color) }];
  /** Changes the part. A front that looks at the robot keeps looking at it when the part is moved. */
  const setPart = (p: Partial<PartConfig>) => {
    const next = { ...part, ...p };
    if (toRobot && p.rotation === undefined) next.rotation = facingRobot(next.x, next.y);
    onPart(next);
  };
  /** Another part or fixing. Moves to its own good starting place unless the user already moved the part. */
  const choose = (kind: PartKind, mount: "flat" | "upright") => {
    const home = defaultPlace(part.mount ?? "flat");
    const untouched = part.x === home.x && part.y === home.y && part.z === home.z;
    setPart({ kind, mount, ...(untouched && defaultPlace(mount)) });
  };
  // The bottom of a standing part is out of reach: its stand is there
  const free = FACES.filter((f) => !(part.mount === "upright" && f === 2));
  const [picked, setPicked] = React.useState<Face[]>(FACES);
  const wanted = picked.filter((f) => free.includes(f));
  const setGun = (g: Partial<GunConfig>) => onGun({ ...gun, ...g });
  const flow = recommendedFlow(gun);
  const facing = facingRobot(part.x, part.y);
  const awayFromRobot = facing > 0 ? facing - 180 : facing + 180;
  const [noPlace, setNoPlace] = React.useState(false);
  React.useEffect(() => setNoPlace(false), [part, gun]);

  return (
    <>
      <Section title="Part">
        <div className="grid grid-cols-3 gap-1.5">
          {PARTS.map((p) => (
            <Tile key={p.kind} active={part.kind === p.kind} title={p.hint} icon={ICONS[p.kind]} onClick={() => choose(p.kind, p.kind === "pipe" ? "flat" : (part.mount ?? "flat"))}>
              {p.label}
            </Tile>
          ))}
        </div>
        <Segmented
          label="How the part is fixed"
          value={part.mount ?? "flat"}
          onChange={(mount) => choose(part.kind, mount)}
          className="mt-3"
          options={[
            { value: "flat", label: "Lying flat", title: "The big face looks up" },
            { value: "upright", label: "Standing up", disabled: part.kind === "pipe", title: part.kind === "pipe" ? "A pipe shows the same front lying down" : "The big face looks forward" },
          ]}
        />
        <Segmented
          label="Which way the front faces"
          value={toRobot ? "robot" : part.rotation === awayFromRobot ? "away" : null}
          onChange={(v) => setPart({ rotation: v === "robot" ? facing : awayFromRobot })}
          className="mt-1.5"
          options={[
            { value: "robot", label: "Faces the robot" },
            { value: "away", label: "Faces away" },
          ]}
        />
      </Section>
      <Section title="Size and place">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumberField label="Size" unit="mm" step={10} min={60} max={400} value={part.size} onChange={(size) => setPart({ size })} />
          <NumberField label="Rotation" unit="°" step={15} min={-180} max={180} value={part.rotation} onChange={(rotation) => setPart({ rotation })} />
          <NumberField label="Table height" unit="mm" step={10} min={20} max={500} value={part.z * 1000} onChange={(v) => setPart({ z: v / 1000 })} />
          <NumberField label="X" unit="mm" step={10} min={-1300} max={1300} value={part.x * 1000} onChange={(v) => setPart({ x: v / 1000 })} />
          <NumberField label="Y" unit="mm" step={10} min={-1300} max={1300} value={part.y * 1000} onChange={(v) => setPart({ y: v / 1000 })} />
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-3 w-full" onClick={() => setNoPlace(!onPlace())}>
          <Crosshair /> Move to where the arm can reach
        </Button>
        {noPlace && (
          <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
            The arm cannot do this job anywhere nearby. Make the part smaller or paint fewer faces.
          </p>
        )}
        <p className="mt-2 text-sm text-muted-foreground">
          Centre of the part in the robot base frame. It must match where the real part is fixed.
        </p>
      </Section>

      <Section title="What to paint">
        <p className="text-sm text-muted-foreground">
          Draw on the part in the picture. A line can run over an edge or round a corner, and the gun follows. Or pick sides, and the app covers them:
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Sides to cover">
          {free.map((f) => {
            const on = picked.includes(f);
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => setPicked(on ? picked.filter((x) => x !== f) : [...picked, f])}
                className={cn("h-10 rounded-[4px] px-3 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-foreground text-background" : "bg-secondary hover:bg-accent")}
              >
                {faceLabel(part, f)}
              </button>
            );
          })}
        </div>
        <Button type="button" variant="outline" className="mt-3 w-full" disabled={!wanted.length} onClick={() => onAuto(wanted)}>
          <Sparkles /> {wanted.length === free.length ? "Cover all sides" : `Cover ${wanted.length} ${wanted.length === 1 ? "side" : "sides"}`}
        </Button>
        {blocked.length > 0 && (
          <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
            Out of reach from here: {blocked.map((f) => faceLabel(part, f).toLowerCase()).join(", ")}. Move the part, or remove those lines.
          </p>
        )}
        {strokeCount > 0 && (
          <p className="mt-2 text-sm text-muted-foreground tabular-nums">
            {strokeCount} {strokeCount === 1 ? "pass" : "passes"} on the part
          </p>
        )}
      </Section>

      <Section title="Spray gun">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Flow" unit="mL/min" step={1} min={1} max={500} value={gun.flow} onChange={(v) => setGun({ flow: v })} />
          <NumberField label="Target film" unit="µm" step={10} min={10} max={1000} value={gun.target} onChange={(target) => setGun({ target })} />
          <NumberField label="Distance" unit="mm" step={10} min={60} max={250} value={gun.standoff} onChange={(standoff) => setGun({ standoff })} />
          <NumberField label="Fan angle" unit="°" step={2} min={8} max={60} value={gun.fan} onChange={(fan) => setGun({ fan })} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>Spray spot ≈ {spotDiameter(gun).toFixed(0)} mm wide</span>
          {Math.round(gun.flow) !== flow && (
            <button type="button" onClick={() => setGun({ flow })} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
              <Target size={13} /> Use {flow} mL/min for {gun.target} µm
            </button>
          )}
        </div>
        <div className="mb-2 mt-4 flex items-center justify-between gap-2 text-sm">
          <span className="font-medium text-muted-foreground">
            Glue: <span className="text-foreground">{glueName(gun.color, tanks)}</span>
            {tank ? ` · ${formatVolume(tank.remaining)} left` : tanks && " · deleted"}
          </span>
          <Link href={glueHref} className="shrink-0 font-semibold text-brand hover:underline">
            Manage glues
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label="Glue">
          {choices.map((c) => (
            <button
              key={c.color}
              type="button"
              role="radio"
              aria-checked={gun.color === c.color}
              aria-label={c.name}
              title={c.name}
              onClick={() => setGun({ color: c.color })}
              className={`size-9 rounded-full ring-1 ring-inset ring-foreground/25 transition-shadow ${
                gun.color === c.color ? "outline outline-[3px] outline-offset-2 outline-foreground" : "hover:outline hover:outline-2 hover:outline-offset-2 hover:outline-input"
              }`}
              style={{ background: c.color }}
            />
          ))}
        </div>
      </Section>

    </>
  );
}
