"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Shown instead of a blank page when a page crashes. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong on this page</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        A job that is running on a robot is not affected, but this page cannot stop it now. Use the emergency stop button of the robot if you need to.
      </p>
      <Button onClick={reset}>Load the page again</Button>
    </main>
  );
}
