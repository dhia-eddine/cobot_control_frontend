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
  cobotReference?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Cobot {
  reference: string;
  ipAddress: string;
  userId?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CobotStatus {
  status: "Running" | "Stopped" | "Paused";
  speed?: number;
}

export interface Kpi {
  id: number;
  cobotReference: string;
  startDate: Date;
  endDate: Date;
  sprayingTime: Date;
  quantityGlueUsed: number;
  createdAt: Date;
}

export interface KpiSummary {
  totalProducedPieces: number;
  totalSprayingTime: string;
  status: string;
  temperature?: number;
  uptime?: number;
}
