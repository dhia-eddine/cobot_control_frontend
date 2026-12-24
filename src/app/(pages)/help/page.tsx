import { Mail, OctagonAlert } from "lucide-react";
import { Page } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const STEPS: [string, string][] = [
  ["Prepare the robot", "On its screen: load rtde_control_loop.urp and switch to Remote Control."],
  ["Switch it on", "The robot’s page always shows the next step in large letters, with its button: Power on, then Release brakes. The arm can start when the wall says Ready."],
  ["Choose a job", "At the bottom of the page, or with Load on the Trajectories tab, where the arm can play every job first. The room shows the path and where the arm is now, and the sheet next to it says what is still missing."],
  ["Clear the area", "The first move goes from where the arm is now to the first point. Check that nothing and nobody is in between."],
  ["Start", "Hold the button until it is full. Pause holds the arm where it is and Continue goes on from there. Stop ends the job. Both are at the bottom of every tab, and a running robot has a Stop at the top of every other page."],
];

const PROBLEMS: [string, string][] = [
  ["“No connection”", "The bridge program is not running or cannot be reached. Start it with: python examples\\rtde_test.py"],
  ["“Not reachable”", "The bridge runs but does not find the robot. Check that the robot is on, on the same network, and that its IP address in this app is right."],
  ["“Protective stop”", "The robot touched something, was pushed, or got a path it cannot follow. Look at the arm first. Then press Unlock the robot and start the job again."],
  ["“No program is loaded” or it stopped by itself", "Load rtde_control_loop.urp on the robot and check that it is in Remote Control."],
  ["A paint job is refused", "The path was checked for collisions from where the arm is now, and no safe way was found. Move the arm by hand to an open space above the table, or open the trajectory with Edit."],
  ["“The database was not available”", "The job is not lost. The bridge keeps it and adds it to the figures when the database is back."],
];

/** What the colour of a robot's room means. */
const COLOURS: [string, string, string][] = [
  ["room-wall", "White", "Ready. The arm stands still until somebody starts a job."],
  ["bg-run text-white", "Green", "A job is running. The arm moves."],
  ["bg-pause text-warning-foreground", "Amber", "Paused. The arm holds still, and can go on at any moment."],
  ["bg-stop text-white", "Red", "The robot stopped itself, or somebody pressed the emergency stop."],
  ["bg-act text-white", "Blue", "Something has to be done first. The page says what."],
  ["hatched bg-secondary", "Striped", "Nothing is known about the robot, so no arm is drawn. Look at the robot itself."],
];

const RIGHTS: [string, boolean, boolean][] = [
  ["Run, pause and stop jobs", true, true],
  ["Create and edit trajectories", true, true],
  ["Refill and manage glue", true, true],
  ["See production figures", true, true],
  ["Export the PDF report", false, true],
  ["Add or delete robots, change their IP address", false, true],
  ["Manage users", false, true],
];

export default function HelpPage() {
  return (
    <Page title="Help">
      <div className="space-y-14">
      <Alert variant="destructive" className="border-0 bg-stop py-6 pl-6 text-lg text-white [&>svg]:left-6 [&>svg]:top-7 [&>svg]:size-7 [&>svg]:text-white [&>svg~*]:pl-12">
        <OctagonAlert />
        <AlertTitle>In danger, use the emergency stop button on the robot</AlertTitle>
        <AlertDescription>
          The Stop button in this app needs the network, the bridge and this browser to work. It does not replace the emergency stop.
        </AlertDescription>
      </Alert>

        <Section title="The room has the colour of the robot">
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {COLOURS.map(([look, name, text]) => (
              <li key={name} className={`flex min-h-44 flex-col justify-between gap-6 rounded-[4px] p-5 ${look}`}>
                <span className="type-wide text-3xl font-extrabold leading-none">{name}</span>
                <span className="font-medium leading-snug">{text}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Run a job">
          <ol className="max-w-3xl space-y-7">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-5 text-lg">
                <span className="type-wide w-12 shrink-0 text-5xl font-extrabold leading-[0.8]">{i + 1}</span>
                <p>
                  <span className="font-bold">{title}.</span> {text}
                </p>
              </li>
            ))}
          </ol>
        </Section>

        <Section title="When something goes wrong">
          <dl className="divide-y border-y">
            {PROBLEMS.map(([problem, answer]) => (
              <div key={problem} className="grid gap-1 py-4 sm:grid-cols-[18rem_1fr] sm:gap-6">
                <dt className="font-bold">{problem}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Who can do what">
          <Table className="text-base">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-0" />
                <TableHead>Operator</TableHead>
                <TableHead>Administrator</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {RIGHTS.map(([what, operator, admin]) => (
                <TableRow key={what}>
                  <TableCell className="pl-0">{what}</TableCell>
                  <TableCell className={operator ? "font-bold" : "text-muted-foreground"}>{operator ? "Yes" : "No"}</TableCell>
                  <TableCell className={admin ? "font-bold" : "text-muted-foreground"}>{admin ? "Yes" : "No"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Mail className="size-4" /> Questions:{" "}
        <a href="mailto:diamandouj@gmail.com" className="text-foreground underline underline-offset-4">
          diamandouj@gmail.com
        </a>
      </p>
      </div>
    </Page>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="type-wide mb-6 text-3xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}
