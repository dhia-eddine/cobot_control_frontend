import type { PaintJob } from "@/lib/paint/plan";
import type { Outcome } from "@/hooks/useCobotSocket";
import type { JobStatus } from "@/lib/robot-state";

export interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

export interface Trajectory {
  id: number;
  name: string;
  configuration: TrajectoryPoint[];
  /** Part, spray gun and gun on/off flags, for paint trajectories. */
  paint?: PaintJob | null;
  /** Null when it was saved before this was recorded. */
  updatedAt: string | null;
}

export interface Cobot {
  reference: string;
  ipAddress: string;
  createdBy: string;
  createdAt: string;
  /** Whether the bridge reaches the robot right now, and what it is doing; null when unknown. */
  online: boolean;
  status: JobStatus | null;
}

export interface Kpi {
  id: number;
  cobotReference: string;
  startDate: Date;
  endDate: Date;
  /** Seconds. */
  sprayingTime: number | null;
  /** Litres; null for plain moves. */
  quantityGlueUsed: number | null;
  /** Hex colour, when the bridge reported it. */
  glueColor?: string | null;
  /** Null for jobs from before these were recorded. */
  outcome?: Outcome | null;
  trajectoryName?: string | null;
  startedBy?: string | null;
  createdAt: Date;
}

export interface KpiSummary {
  /** Jobs that ran to the end, and jobs that did not. */
  numberOfProducedPieces: number;
  numberOfInterruptedJobs: number;
  /** Litres. */
  totalQuantityGlue: number;
  /** hh:mm:ss */
  totalOperatingTime: string;
  totalSprayingTime: string;
  averageTimePerPiece: string;
}
