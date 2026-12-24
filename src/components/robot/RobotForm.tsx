"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { ErrorAlert } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GUN_LENGTH } from "@/lib/paint/plan";
import { isIPv4 } from "@/lib/validation";
import { cn } from "@/lib/utils";

export interface RobotFields {
  reference: string;
  ipAddress: string;
  /** Metres; null = not known. */
  toolLength: number | null;
}

type Tool = "unknown" | "none" | "gun" | "other";
const TOOLS: { value: Tool; label: string }[] = [
  { value: "unknown", label: "Not sure" },
  { value: "none", label: "No tool" },
  { value: "gun", label: "Spray gun" },
  { value: "other", label: "Another tool" },
];
const toolOf = (length: number | null): Tool => (length === null ? "unknown" : length === 0 ? "none" : length === GUN_LENGTH ? "gun" : "other");

/** Name, address and tool of a robot. The name of one that exists cannot be changed: everything else is filed under it. */
export default function RobotForm({ robot, action, backHref, onSave }: {
  /** Given when the robot exists already. */
  robot?: RobotFields;
  action: string;
  backHref: string;
  /** Returns where to go next. */
  onSave: (robot: RobotFields) => Promise<string>;
}) {
  const router = useRouter();
  const [reference, setReference] = useState(robot?.reference ?? "");
  const [ipAddress, setIpAddress] = useState(robot?.ipAddress ?? "");
  const [tool, setTool] = useState<Tool>(toolOf(robot?.toolLength ?? null));
  const [length, setLength] = useState(robot?.toolLength ? String(Math.round(robot.toolLength * 1000)) : "");
  // Says what is wrong only after the first try to save, or to test the address
  const [checked, setChecked] = useState<"nothing" | "address" | "all">("nothing");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<{ ip: string; state: "busy" | "yes" | "no" } | null>(null);

  const nameProblem = !reference.trim() ? "Give the robot a name." : null;
  const ipProblem = isIPv4(ipAddress) ? null : "Four numbers from 0 to 255, such as 192.168.1.10.";
  const mm = Number(length);
  const toolProblem = tool === "other" && !(mm > 0 && mm <= 600) ? "A length from 1 to 600 mm." : null;
  const tested = test?.ip === ipAddress.trim() ? test.state : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecked("all");
    if (nameProblem || ipProblem || toolProblem) return;
    setSaving(true);
    setError(null);
    const toolLength = { unknown: null, none: 0, gun: GUN_LENGTH, other: mm / 1000 }[tool];
    try {
      router.push(await onSave({ reference: reference.trim(), ipAddress: ipAddress.trim(), toolLength }));
    } catch (err) {
      setError(errorMessage(err, "Could not save. Try again."));
      setSaving(false);
    }
  };

  const tryAddress = async () => {
    setChecked((c) => (c === "all" ? c : "address"));
    if (ipProblem) return;
    const ip = ipAddress.trim();
    setTest({ ip, state: "busy" });
    try {
      const { data } = await api.get<{ reachable: boolean }>("/cobots/test-address", { params: { ipAddress: ip } });
      setTest({ ip, state: data.reachable ? "yes" : "no" });
    } catch (err) {
      setTest(null);
      setError(errorMessage(err, "The address could not be tested."));
    }
  };

  return (
    <Card className="p-6">
      <form onSubmit={submit} noValidate className="space-y-7">
        {error && <ErrorAlert message={error} />}
        {!robot && (
          <Field id="reference" label="Name" hint="As it is written on the robot, for example UR-10. It cannot be changed later." problem={checked === "all" ? nameProblem : null}>
            <Input id="reference" value={reference} onChange={(e) => setReference(e.target.value)} autoFocus maxLength={50} aria-invalid={checked === "all" && !!nameProblem} aria-describedby="reference-hint" className="h-12 text-base" />
          </Field>
        )}
        <Field id="ipAddress" label="IP address" hint="On the robot: Settings, System, Network." problem={checked !== "nothing" ? ipProblem : null}>
          <div className="flex gap-2">
            <Input id="ipAddress" value={ipAddress} onChange={(e) => setIpAddress(e.target.value)} autoFocus={!!robot} inputMode="decimal" autoComplete="off" aria-invalid={checked !== "nothing" && !!ipProblem} aria-describedby="ipAddress-hint" className="h-12 min-w-0 font-mono text-base" />
            <Button type="button" variant="outline" size="lg" onClick={tryAddress} disabled={tested === "busy"}>
              {tested === "busy" && <Loader2 className="animate-spin" />} Test
            </Button>
          </div>
          <p role="status" className="empty:hidden">
            {tested === "yes" && (
              <span className="flex items-center gap-2 font-semibold text-success">
                <Check className="size-5" /> A robot answers there.
              </span>
            )}
            {tested === "no" && (
              <span className="flex gap-2 font-semibold text-destructive">
                <X className="mt-0.5 size-5 shrink-0" /> No robot answers there. Check that it is on, and compare the address with its screen.
              </span>
            )}
          </p>
        </Field>
        <Field id="tool" label="What is mounted on the arm?" hint="The app keeps its tip above the table. Paint jobs always count with the spray gun." problem={checked === "all" ? toolProblem : null}>
          <div role="radiogroup" aria-labelledby="tool-label" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TOOLS.map((t) => (
              <label
                key={t.value}
                className={cn("relative flex h-12 cursor-pointer items-center justify-center rounded-md border px-2 text-center text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card", tool === t.value ? "border-foreground bg-foreground text-background" : "border-input hover:bg-accent")}
              >
                <input type="radio" name="tool" value={t.value} checked={tool === t.value} onChange={() => setTool(t.value)} className="absolute inset-0 cursor-pointer opacity-0" />
                {t.label}
              </label>
            ))}
          </div>
          {tool === "other" && (
            <label className="flex items-center gap-3 pt-1 text-sm font-semibold">
              Length from the flange to its tip
              <Input value={length} onChange={(e) => setLength(e.target.value)} type="number" min={1} max={600} inputMode="numeric" className="w-28 text-base" /> mm
            </label>
          )}
        </Field>
        <div className="flex gap-3">
          <Button type="submit" size="lg" disabled={saving}>
            {saving && <Loader2 className="animate-spin" />} {action}
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href={backHref}>Cancel</Link>
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Field({ id, label, hint, problem, children }: { id: string; label: string; hint: string; problem: string | null; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label id={`${id}-label`} htmlFor={id} className="text-base font-bold">{label}</Label>
      {children}
      <p id={`${id}-hint`} className={problem ? "text-sm font-semibold text-destructive" : "text-sm text-muted-foreground"}>{problem ?? hint}</p>
    </div>
  );
}
