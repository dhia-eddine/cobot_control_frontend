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
| `src/app/(pages)` | One folder per page. `cobots/[reference]` is the robot page: control, KPIs, trajectories, glue. |
| `src/hooks/useCobotSocket.ts` | The live connection to the bridge: state, pose, commands. |
| `src/lib/robot-state.ts` | What the robot's modes mean and which buttons they allow. |
| `src/lib/trajectory/safety.ts` | Checks on a path: reach, table, base, joint limits. |
| `src/lib/paint` | Paint planning: parts, gun, coverage, arm kinematics and clearance. |

The checks in the app help to catch mistakes early. They do not replace the robot's own safety settings, a risk
assessment or the emergency stop.

## Checks

```powershell
npm test                 # paths, kinematics, robot states, KPI sums
npm run lint
npm run typecheck
```
