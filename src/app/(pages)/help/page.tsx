import type { Metadata } from "next";
import { Mail, OctagonAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Help · Cobot Control" };

const STEPS: [string, string][] = [
  ["Prepare the robot", "On its screen: load rtde_control_loop.urp and switch to Remote Control."],
  ["Switch it on", "On the Control tab press Power on, wait until the arm says “Brakes on”, then press Release brakes. The arm is ready when it says “Ready”."],
  ["Choose a trajectory", "In the list on the Control tab, or with the green arrow on the Trajectories tab. The 3D view shows the path and where the arm is now."],
  ["Clear the area", "The first move goes from where the arm is now to the first point. Check that nothing and nobody is in between."],
  ["Start", "Pause holds the arm where it is and Continue goes on from there. Stop ends the job. Both work on every tab."],
];

const PROBLEMS: [string, string][] = [
  ["“No connection to the robot bridge”", "The bridge program is not running or cannot be reached. Start it with: python examples\\rtde_test.py"],
  ["Arm “Not reachable”", "The bridge runs but does not find the robot. Check that the robot is on, on the same network, and that its IP address in this app is right."],
  ["“Protective stop”", "The robot touched something, was pushed, or got a path it cannot follow. Look at the arm first. Then press Unlock the robot and start the job again."],
  ["“No program is loaded” or it stopped by itself", "Load rtde_control_loop.urp on the robot and check that it is in Remote Control."],
  ["A paint job is refused", "The path was checked for collisions from where the arm is now, and no safe way was found. Move the arm by hand to an open space above the table, or open the trajectory with Edit."],
  ["“The database was not available”", "The job is not lost. The bridge keeps it and adds it to the KPIs when the database is back."],
];

const RIGHTS: [string, boolean, boolean][] = [
  ["Run, pause and stop jobs", true, true],
  ["Create and edit trajectories", true, true],
  ["Refill and manage glue", true, true],
  ["See KPIs", true, true],
  ["Export the PDF report", false, true],
  ["Add or delete robots, change their IP address", false, true],
  ["Manage users", false, true],
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Help" description="Running a job, and what to do when something goes wrong." className="mb-0" />

      <Alert variant="destructive">
        <OctagonAlert />
        <AlertTitle>In danger, use the emergency stop button on the robot</AlertTitle>
        <AlertDescription>
          The Stop button in this app needs the network, the bridge and this browser to work. It does not replace the emergency stop.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Run a job</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-4">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-3 text-sm">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                <span>
                  <span className="font-medium">{title}.</span> <span className="text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">When something goes wrong</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y text-sm">
            {PROBLEMS.map(([problem, answer]) => (
              <div key={problem} className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[15rem_1fr] sm:gap-6">
                <dt className="font-medium">{problem}</dt>
                <dd className="text-muted-foreground">{answer}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Who can do what</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-0" />
                <TableHead className="text-center">Operator</TableHead>
                <TableHead className="text-center">Administrator</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {RIGHTS.map(([what, operator, admin]) => (
                <TableRow key={what}>
                  <TableCell className="pl-0">{what}</TableCell>
                  <TableCell className="text-center text-muted-foreground">{operator ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-center text-muted-foreground">{admin ? "Yes" : "No"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Mail className="size-4" /> Questions:{" "}
        <a href="mailto:diamandouj@gmail.com" className="text-foreground underline underline-offset-4">
          diamandouj@gmail.com
        </a>
      </p>
    </div>
  );
}
