"use client";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import type { Kpi } from "@/app/(pages)/cobots/[reference]/types";
import { API_CONFIG } from "@/configs";
import type { GlueColor } from "@/lib/paint/colors";

/** Volumes are litres. */
export interface GlueTank {
  color: string;
  name: string;
  /** False until the tank is filled for the first time. */
  configured: boolean;
  capacity: number;
  remaining: number;
  /** Used since the last refill or correction. */
  used: number;
  jobs: number;
  updatedAt: string | null;
}

export interface GlueEvent {
  id: number;
  color: string;
  kind: "refill" | "correction";
  amount: number;
  levelAfter: number;
  createdAt: string;
}

export interface GlueOverview {
  tanks: GlueTank[];
  /** Names by colour, deleted glues included. */
  names: GlueColor[];
  /** Used by jobs that did not report a colour, so not taken off any tank. */
  unrecorded: number;
  history: GlueEvent[];
}

export interface GlueDetail {
  tank: GlueTank;
  totalUsed: number;
  totalJobs: number;
  lastUsedAt: string | null;
  /** Of the last 30 days. */
  jobs: Kpi[];
  history: GlueEvent[];
}

export interface GlueForm {
  name: string;
  capacity: number;
  level: number;
}

export type TankState = "unset" | "empty" | "low" | "ok";
export const LOW_LEVEL = 0.2;

export function tankState(t: GlueTank): TankState {
  if (!t.configured) return "unset";
  if (t.remaining < 0.0005) return "empty";
  return t.remaining / t.capacity < LOW_LEVEL ? "low" : "ok";
}

const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("access_token")}` });

/** Glue levels of a cobot, refreshed every 10 s while the page is visible. */
export function useGlue(cobotReference: string) {
  const url = `${API_CONFIG.API_URL}/cobots/${cobotReference}/glue`;
  const [data, setData] = useState<GlueOverview | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const r = await axios.get<GlueOverview>(url, { headers: headers() });
      setData(r.data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [url]);

  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && reload();
    reload();
    const id = setInterval(tick, 10_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  const detail = useCallback(
    async (color: string) => (await axios.get<GlueDetail>(`${url}/${color.slice(1)}`, { headers: headers() })).data,
    [url]
  );

  /** These throw an axios error when refused. */
  const create = async (form: GlueForm & { color: string }) => {
    const r = await axios.post<GlueOverview>(url, form, { headers: headers() });
    setData(r.data);
  };
  const update = async (color: string, form: GlueForm) => {
    const r = await axios.put<GlueOverview>(`${url}/${color.slice(1)}`, form, { headers: headers() });
    setData(r.data);
  };
  const remove = async (color: string) => {
    const r = await axios.delete<GlueOverview>(`${url}/${color.slice(1)}`, { headers: headers() });
    setData(r.data);
  };
  const refill = async (color: string, amount: number) => {
    const r = await axios.post<GlueOverview>(`${url}/${color.slice(1)}/refill`, { amount }, { headers: headers() });
    setData(r.data);
  };

  return { data, failed, reload, detail, create, update, remove, refill };
}

export type Glue = ReturnType<typeof useGlue>;
