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
import { formatVolume, type PaintStats } from "@/lib/paint/deposit";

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
  estimate: PaintStats | null;
  /** The user's glues; undefined until they are loaded. */
  tanks?: GlueTank[];
  /** Where glues are created. */
  glueHref: string;
}

export default function PaintPanel({ part, onPart, gun, onGun, strokeCount, blocked, onAuto, onPlace, estimate, tanks, glueHref }: Props) {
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
      <Section title="1. Choose the part">
        <div className="grid grid-cols-3 gap-2">
          {PARTS.map((p) => (
            <button
              key={p.kind}
              type="button"
              title={p.hint}
              aria-pressed={part.kind === p.kind}
              onClick={() => choose(p.kind, p.kind === "pipe" ? "flat" : (part.mount ?? "flat"))}
              className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-3 text-xs font-medium transition ${
                part.kind === p.kind
                  ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                  : "border-border text-muted-foreground hover:border-input hover:bg-accent"
              }`}
            >
              {ICONS[p.kind]}
              {p.label}
            </button>
          ))}
        </div>
        <h3 className="mb-2 mt-5 text-sm font-medium">How it is fixed</h3>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="How the part is fixed">
          {([["flat", "Lying flat"], ["upright", "Standing up"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={(part.mount ?? "flat") === id}
              disabled={id === "upright" && part.kind === "pipe"}
              title={id === "upright" ? (part.kind === "pipe" ? "A pipe shows the same front lying down" : "The big face looks forward") : "The big face looks up"}
              onClick={() => choose(part.kind, id)}
              className={`h-8 rounded-md text-xs font-medium transition-colors disabled:opacity-40 ${
                (part.mount ?? "flat") === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <h3 className="mb-2 mt-5 text-sm font-medium">Front faces</h3>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Which way the front faces">
          {[
            { label: "The robot", on: toRobot, turn: facingRobot(part.x, part.y) },
            { label: "Away from the robot", on: part.rotation === awayFromRobot, turn: awayFromRobot },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={o.on}
              onClick={() => setPart({ rotation: o.turn })}
              className={`h-8 rounded-md text-xs font-medium transition-colors ${
                o.on ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <h3 className="mb-2 mt-5 text-sm font-medium">Size and position</h3>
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
          <p role="alert" className="mt-2 text-xs text-destructive">
            The arm cannot do this job anywhere nearby. Make the part smaller or paint fewer faces.
          </p>
        )}
        <p className="mt-2 text-[11px] text-muted-foreground">
          Centre of the part in the robot base frame. It must match where the real part is fixed.
        </p>
      </Section>

      <Section title="2. Draw what to paint">
        <p className="text-sm text-muted-foreground">
          Draw on any side of the part in the 3D view. A line can run over an edge or round a corner, and the gun follows. Or pick sides and let the app cover them:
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
                className={`h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
                  on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-accent"
                }`}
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
          <p role="alert" className="mt-2 text-xs text-destructive">
            Out of reach from here: {blocked.map((f) => faceLabel(part, f).toLowerCase()).join(", ")}. Move the part, or remove those lines.
          </p>
        )}
        {strokeCount > 0 && (
          <p className="mt-2 text-xs text-muted-foreground tabular-nums">
            {strokeCount} {strokeCount === 1 ? "pass" : "passes"} on the part
          </p>
        )}
      </Section>

      <Section title="3. Spray gun">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Flow" unit="mL/min" step={1} min={1} max={500} value={gun.flow} onChange={(v) => setGun({ flow: v })} />
          <NumberField label="Target film" unit="µm" step={10} min={10} max={1000} value={gun.target} onChange={(target) => setGun({ target })} />
          <NumberField label="Distance" unit="mm" step={10} min={60} max={250} value={gun.standoff} onChange={(standoff) => setGun({ standoff })} />
          <NumberField label="Fan angle" unit="°" step={2} min={8} max={60} value={gun.fan} onChange={(fan) => setGun({ fan })} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Spray spot ≈ {spotDiameter(gun).toFixed(0)} mm wide</span>
          {Math.round(gun.flow) !== flow && (
            <button type="button" onClick={() => setGun({ flow })} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
              <Target size={13} /> Use {flow} mL/min for {gun.target} µm
            </button>
          )}
        </div>
        <div className="mb-2 mt-4 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-muted-foreground">
            Glue: <span className="text-foreground">{glueName(gun.color, tanks)}</span>
            {tank ? ` · ${formatVolume(tank.remaining)} left` : tanks && " · deleted"}
          </span>
          <Link href={glueHref} className="shrink-0 font-medium text-primary hover:underline">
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
              className={`size-7 rounded-full border border-black/10 transition-shadow ${
                gun.color === c.color ? "ring-2 ring-primary ring-offset-2 ring-offset-card" : "hover:ring-2 hover:ring-border"
              }`}
              style={{ background: c.color }}
            />
          ))}
        </div>
      </Section>

      <Section title="Estimate per part">
        {estimate && estimate.usedMl > 0 ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <Row k="Glue used" v={formatVolume(estimate.usedMl / 1000)} strong />
            <Row k="Coverage" v={`${Math.round(estimate.coverage * 100)}%`} strong />
            {estimate.faces.length > 1 &&
              estimate.faces.map((f) => <Row key={f.face} k={`${faceLabel(part, f.face)} covered`} v={`${Math.round(f.coverage * 100)}%`} />)}
            <Row k="On the part" v={formatVolume(estimate.onPartMl / 1000)} />
            <Row k="Overspray" v={formatVolume((estimate.usedMl - estimate.onPartMl) / 1000)} />
            <Row k="Average film" v={`${estimate.thickness.toFixed(0)} µm`} />
            <Row k="Gun-on time" v={`${estimate.sprayS.toFixed(1)} s`} />
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Draw on the part to see how much glue it needs.</p>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">
          At 80 mm/s, assuming 20% of the glue is lost as mist. Check the flow against your real gun.
        </p>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 text-card-foreground shadow-sm sm:p-5">
      <h2 className="mb-4 font-semibold leading-none tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className={`tabular-nums ${strong ? "font-semibold" : "font-medium"}`}>{v}</dd>
    </div>
  );
}
