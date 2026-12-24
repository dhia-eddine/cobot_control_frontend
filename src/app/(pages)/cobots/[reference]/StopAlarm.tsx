import { EmergencyAlarm } from "@/components/shell/EmergencyAlarm";
import type { CobotSocket } from "@/hooks/useCobotSocket";

/** For the Stop of this page. Those of other pages have EmergencyAlarms. */
export default function StopAlarm({ robot, onStop }: { robot: CobotSocket; onStop: () => void }) {
  const { stopping, stopFailure } = robot;
  if (stopping !== "late" && stopFailure === null) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[100]">
      <EmergencyAlarm reason={stopFailure} busy={!!stopping} onRetry={onStop} onSettled={robot.standsStill} />
    </div>
  );
}
