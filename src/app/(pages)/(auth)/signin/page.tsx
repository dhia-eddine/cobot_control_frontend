"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { Boundary } from "@/components/feedback/Boundary";
import EmergencyAlarms from "@/components/shell/EmergencyAlarm";
import StopRobot from "@/components/shell/StopRobot";
import { Logo } from "@/components/shell/Logo";
import { WallWord } from "@/components/shell/WallWord";
import type { Insets } from "@/components/stage/engine";
import type { StageHandle } from "@/components/stage/Stage";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useIsDark, useIsWide } from "@/hooks/use-media";
import { knownRobots, robotInPath } from "@/lib/known-robots";
import { getSession, getToken, setToken } from "@/lib/session";
import { toWaypoint, TOOL_DOWN } from "@/lib/trajectory/patterns";

const Stage = dynamic(() => import("@/components/stage/Stage"), { ssr: false });
const INSETS: Insets = { top: 110, right: 460, bottom: 40, left: 60 };

/** A ribbon in the air, for an arm that has nothing else to do. */
const ribbon = () =>
  Array.from({ length: 121 }, (_, i) => {
    const t = (i / 120) * Math.PI * 2;
    return toWaypoint({ x: 0.34 * Math.sin(t), y: -0.68 + 0.17 * Math.sin(2 * t), z: 0.36 + 0.13 * Math.cos(3 * t) }, TOOL_DOWN);
  });

export default function SignIn() {
  const router = useRouter();
  const wide = useIsWide(), dark = useIsDark();
  const stage = useRef<StageHandle>(null);
  const path = useMemo(ribbon, []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [expired, setExpired] = useState(false);
  const [next, setNext] = useState("/cobots");
  /** The robot somebody was looking at when the session ran out, and those that were moving. The old session can still stop them. */
  const [stoppable, setStoppable] = useState<string[]>([]);

  // Set by SessionGuard when a token runs out: say why, and return there after sign-in.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setExpired(params.get("expired") === "1");
    // Only addresses of this site: "//host" and "/\\host" would lead to another one
    const target = params.get("next");
    const safe = target && /^\/(?![/\\]|signin)/.test(target) ? target : "/cobots";
    setNext(safe);
    if (getSession()) return router.replace(safe); // already signed in
    if (getToken()) setStoppable([...new Set([robotInPath(safe), ...knownRobots().filter((r) => r.moving).map((r) => r.reference)])].filter((r) => r !== null));
  }, [router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post<{ access_token: string }>("/auth/sign-in", { email, password });
      setToken(data.access_token);
      router.replace(next);
    } catch (err) {
      setError(errorMessage(err, "Could not sign in. Please try again."));
      setLoading(false);
    }
  };

  // The arm on this page is a picture. While a real one may be moving, it must not be taken for that one
  const alive = wide && !stoppable.length;

  return (
    <div data-room="ready" className="room-wall relative min-h-dvh overflow-hidden text-room-ink">
      <EmergencyAlarms />
      <div className="pointer-events-none absolute left-10 top-10 hidden h-[62%] lg:block lg:w-[calc(100%-33rem)]">
        <WallWord text="Cobot Control" className="h-full" />
      </div>
      {alive && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <Boundary quiet>
            <Stage
              ref={stage}
              points={path}
              follow="job"
              room={`signin-${dark}`}
              insets={INSETS}
              onHud={({ state }) => {
                if (state !== "idle" && state !== "done") return;
                if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
                stage.current?.setSpeed(3);
                stage.current?.play();
              }}
              className="absolute inset-0"
            />
          </Boundary>
        </div>
      )}

      <main className="relative flex min-h-dvh items-center justify-center p-4 lg:ml-auto lg:w-[30rem] lg:items-stretch lg:p-6">
        <div className="flex w-full max-w-md flex-col justify-center rounded-[4px] bg-card p-6 text-card-foreground sm:p-10">
          <Logo className="mb-10 h-14 self-start" />
          <h1 className="type-wide mb-7 text-5xl font-extrabold leading-none">Sign in</h1>
          <div className="mb-6 space-y-3 empty:hidden">
            {expired && !error && (
              <Alert>
                <AlertCircle />
                <AlertDescription>Your session has expired. Please sign in again.</AlertDescription>
              </Alert>
            )}
            {stoppable.map((robot) => (
              <div key={robot} className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] bg-secondary p-4">
                <p className="font-bold">Is {robot} moving?</p>
                <StopRobot reference={robot} label={`Stop ${robot}`} />
              </div>
            ))}
            {error && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </div>

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="email" className="text-base font-bold">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="h-14 text-lg" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-base font-bold">Password</Label>
              <div className="relative">
                <Input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-14 pr-14 text-lg" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1.5 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-5"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>
            <Button type="submit" className="h-14 w-full text-lg font-bold" disabled={loading}>
              {loading && <Loader2 className="animate-spin" />}
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted-foreground">No account? Ask an administrator to create one for you.</p>
        </div>
      </main>
    </div>
  );
}
