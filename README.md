# Cobot control: web app

Next.js app to plan trajectories and paint jobs, run them on Universal Robots arms and follow production.

## Start

Start the [backend](../cobot_control_backend/README.md) and the
[robot bridge](../RTDE_Python_Client_Library/bridge/README.md) first, then:

```powershell
npm install
npm run dev              # http://localhost:3001
```

For daily use, build it once and run `npm run build`, then `npm start`.

By default the app looks for the API on port 3000 and the bridge on port 5000 of the computer that serves the page.
To change that, set these in `.env.local` before building:

```
NEXT_PUBLIC_API_URL=http://192.168.1.20:3000
NEXT_PUBLIC_SOCKET_URL=http://192.168.1.20:5000
```

## Where things are

| Folder | What |
| --- | --- |
| `src/app/(pages)/cobots/[reference]` | The robot's page: `RunView` (the room with the arm), `RobotPanel` (checklist, job, joints), `ControlBar` with Start, Pause and Stop below every tab, `next-step.ts` (what the wall says). |
| `src/components/shell` | The top bar, the strip with a Stop for every robot that moves, the walls and the large words on them. |
| `src/components/stage` | The 3D picture: `engine` (camera, light, drawing loop), `studio` (lamps, floor), `path`, `motion` (plays a path), `pointer` (editing). `Stage` puts them together. |
| `src/components/editor` | The trajectory editor: `useWork` holds the work and its checks, the rest shows it. |
| `src/hooks/useCobotSocket.ts` | The live connection to the bridge: state, pose, commands. |
| `src/lib/robot-state.ts` | What the robot's modes mean, what the wall and the checklist show, which buttons are allowed. |
| `src/lib/trajectory/safety.ts` | Checks on a path: reach, table, base, joint limits. |
| `src/lib/paint` | Paint planning: parts, gun, coverage, arm kinematics and clearance. |

## Look

The room is the signal: a robot's page has no frame around the arm, and the whole page takes the colour of the machine's
state, so that it can be read from the other end of the workshop. Set `data-room` on an element and everything in it follows
(`--room`, `--room-ink`, `--room-path`), the reflections on the arm included.

The colours are in `src/app/globals.css`, for the light and the dark theme. Green, amber, red and blue are reserved for that
state; buttons that are not about the machine are black (white in the dark theme). A simulation always stands in a neutral room.
An arm is drawn only where the bridge reports it. When nobody knows where it is, the room is striped and empty.

The desk with Stop lies above every dialog and menu (`src/hooks/use-desk.ts`), so one press is always enough.

The checks in the app help to catch mistakes early. They do not replace the robot's own safety settings, a risk
assessment or the emergency stop.

## Checks

```powershell
npm test                 # paths, kinematics, robot states, KPI sums
npm run lint
npm run typecheck
```
