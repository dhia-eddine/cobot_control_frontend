"use client";
import api from "@/app/services/api";
import { Page } from "@/components/page-header";
import RobotForm from "@/components/robot/RobotForm";
import { useRobots } from "@/components/shell/RobotsProvider";

export default function AddRobot() {
  const { reload } = useRobots();
  return (
    <Page narrow title="Add a robot">
      <RobotForm
        action="Add robot"
        backHref="/cobots"
        onSave={async (robot) => {
          await api.post("/cobots", robot);
          reload();
          return `/cobots/${encodeURIComponent(robot.reference)}`;
        }}
      />
    </Page>
  );
}
