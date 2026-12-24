"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { WallMessage } from "@/components/feedback/WallMessage";
import { Button } from "@/components/ui/button";
import { robotInPath } from "@/lib/known-robots";

/** Shown instead of a blank page when a page crashes. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <WallMessage word="Page error" robot={robotInPath(usePathname())} actions={<Button size="lg" onClick={reset}>Load the page again</Button>}>
      This page could not be shown. A job that is running on a robot is not affected: it goes on. In danger, use the emergency stop button of the robot.
    </WallMessage>
  );
}
