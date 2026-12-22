"use client";
import { useState } from "react";
import axios from "axios";
import { Check, Loader2, Pipette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorAlert } from "@/components/feedback/states";
import NumberField from "@/components/trajectory/NumberField";
import type { Glue, GlueTank } from "@/hooks/useGlue";
import { isPale, looksLike, SUGGESTED_COLORS } from "@/lib/paint/colors";
import { formatVolume } from "@/lib/paint/deposit";
import { cn } from "@/lib/utils";
import TankView from "./TankView";

const floor1 = (ml: number) => Math.floor(ml * 10 + 1e-6) / 10; // never round up past what fits

/** What the server refused, or a plain sentence when it could not be reached. */
export function saveError(err: unknown): string {
  const message = axios.isAxiosError(err) ? err.response?.data?.message : null;
  return message ? [message].flat().join(". ") : "Could not save. Check that the backend is running and try again.";
}

type Mode = { mode: "create" } | { mode: "edit" | "refill"; tank: GlueTank };

/** Create a glue, edit its name and tank, or refill it. Volumes are typed in mL. */
export default function GlueDialog({ glue, onClose, ...props }: Mode & { glue: Glue; onClose: () => void }) {
  const [tank] = useState(props.mode === "create" ? null : props.tank); // the 10 s refresh must not move the numbers while typing
  const { mode } = props;
  const others = (glue.data?.tanks ?? []).filter((t) => t.color !== tank?.color);
  const [color, setColor] = useState(() => tank?.color ?? SUGGESTED_COLORS.find((c) => !others.some((t) => t.color === c.color))?.color ?? "#64748b");
  const [typedName, setTypedName] = useState<string | null>(tank?.name ?? null);
  const suggested = SUGGESTED_COLORS.find((c) => c.color === color)?.name ?? "";
  const name = typedName ?? suggested;

  const room = tank ? floor1((tank.capacity - tank.remaining) * 1000) : 0;
  const [amount, setAmount] = useState(room);
  const [capacity, setCapacity] = useState((tank?.capacity ?? 1) * 1000);
  const [level, setLevel] = useState(tank ? floor1(tank.remaining * 1000) : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refilling = mode === "refill";
  const after = refilling ? tank!.remaining + amount / 1000 : level / 1000;
  const size = refilling ? tank!.capacity : capacity / 1000;
  const sameColor = others.find((t) => t.color === color);
  const similar = mode === "create" ? others.find((t) => looksLike(t.color, color)) : undefined;

  const problem = (() => {
    if (refilling) {
      if (room <= 0) return "This tank is already full.";
      if (amount > room) return `Only ${formatVolume(room / 1000)} fits in this tank.`;
      return amount <= 0 ? "Enter how much glue you add." : null;
    }
    if (sameColor) return `${sameColor.name} already has this colour. Choose another one.`;
    if (!name.trim()) return "Give the glue a name.";
    if (others.some((t) => t.name.toLowerCase() === name.trim().toLowerCase())) return `There is already a glue called ${name.trim()}.`;
    if (capacity < 10) return "The tank must hold at least 10 mL.";
    return level > capacity ? "The level cannot be more than the tank size." : null;
  })();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem || busy) return;
    setBusy(true);
    setError(null);
    try {
      const form = { name: name.trim(), capacity: capacity / 1000, level: level / 1000 };
      if (mode === "create") await glue.create({ ...form, color });
      else if (mode === "edit") await glue.update(tank!.color, form);
      else await glue.refill(tank!.color, amount / 1000);
      onClose();
    } catch (err) {
      setError(saveError(err));
      setBusy(false);
    }
  };

  const title = { create: "New glue", edit: `Edit ${tank?.name}`, refill: `Refill ${tank?.name}` }[mode];
  const about = {
    create: "Choose a colour and tell us about its tank.",
    edit: "The colour stays the same, because jobs and trajectories use it.",
    refill: "Enter how much glue you pour in.",
  }[mode];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-6">{title}</DialogTitle>
          <DialogDescription>{about}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="space-y-5">
          {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
          <div className="flex gap-5">
            <TankView
              color={color}
              level={size > 0 ? (refilling ? tank!.remaining : after) / size : 0}
              ghost={refilling ? after / size : undefined}
              className={cn("hidden w-24 shrink-0 sm:block", mode === "create" ? "h-72" : "h-52")}
            />
            <div className="min-w-0 flex-1 space-y-4">
              {mode === "create" && (
                <fieldset>
                  <legend className="mb-2 text-xs font-medium text-muted-foreground">Colour</legend>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED_COLORS.map((c) => {
                      const taken = others.find((t) => t.color === c.color);
                      return (
                        <button
                          key={c.color}
                          type="button"
                          aria-label={taken ? `${c.name}, already used by ${taken.name}` : c.name}
                          aria-pressed={color === c.color}
                          title={taken ? `Used by ${taken.name}` : c.name}
                          disabled={!!taken}
                          onClick={() => setColor(c.color)}
                          className={cn(
                            "flex size-8 items-center justify-center rounded-full border border-black/15 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                            color === c.color ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "hover:ring-2 hover:ring-border",
                            taken && "opacity-20 hover:ring-0"
                          )}
                          style={{ background: c.color }}
                        >
                          {color === c.color && <Check className={cn("size-4", isPale(c.color) ? "text-black" : "text-white")} />}
                        </button>
                      );
                    })}
                    <label
                      title="Any other colour"
                      className="relative flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-input px-3 text-xs font-medium focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 hover:bg-accent"
                    >
                      <Pipette className="size-3.5" /> Custom
                      <input
                        type="color"
                        aria-label="Custom colour"
                        value={color}
                        onChange={(e) => setColor(e.target.value.toLowerCase())}
                        className="absolute inset-0 size-full cursor-pointer opacity-0"
                      />
                    </label>
                  </div>
                  {similar && !sameColor && (
                    <p className="mt-2 text-xs text-amber-700">This looks a lot like {similar.name}, so they will be hard to tell apart in the charts.</p>
                  )}
                </fieldset>
              )}
              {!refilling && (
                <div className="grid gap-1.5">
                  <Label htmlFor="glue-name" className="text-xs text-muted-foreground">Name</Label>
                  <Input id="glue-name" value={name} maxLength={40} placeholder="e.g. Epoxy blue" onChange={(e) => setTypedName(e.target.value)} />
                </div>
              )}
              {refilling ? (
                <>
                  <NumberField label="Glue to add" unit="mL" step={50} min={0} value={amount} onChange={setAmount} />
                  <div className="flex flex-wrap gap-2">
                    {[100, 250, 500]
                      .filter((v) => v < room)
                      .map((v) => (
                        <Button key={v} type="button" size="sm" variant={amount === v ? "default" : "outline"} onClick={() => setAmount(v)}>
                          {v} mL
                        </Button>
                      ))}
                    <Button type="button" size="sm" variant={amount === room ? "default" : "outline"} onClick={() => setAmount(room)} disabled={room <= 0}>
                      Fill up
                    </Button>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <NumberField label="Tank size" unit="mL" step={100} min={0} max={1_000_000} value={capacity} onChange={setCapacity} />
                  <NumberField label="Glue in it now" unit="mL" step={50} min={0} value={level} onChange={setLevel} />
                </div>
              )}
              <p className="text-sm" aria-live="polite">
                {problem ? (
                  <span className="text-destructive">{problem}</span>
                ) : (
                  <>
                    <span className="text-muted-foreground">{refilling ? "Level after: " : "Level: "}</span>
                    <span className="font-semibold">{formatVolume(after)}</span>
                    <span className="text-muted-foreground"> of {formatVolume(size)}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!!problem || busy}>
              {busy && <Loader2 className="animate-spin" />}
              {{ create: "Create glue", edit: "Save changes", refill: "Refill" }[mode]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
