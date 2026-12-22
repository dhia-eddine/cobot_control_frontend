"use client";
import { useId } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ACTIVITY, ACTIVITY_SOFT } from "@/lib/kpi";
import { isPale } from "@/lib/paint/colors";
import { cn } from "@/lib/utils";

export interface Series<T> {
  key: string;
  name: string;
  color: string;
  value: (row: T) => number | null;
}

interface ChartProps<T> {
  data: T[];
  series: Series<T>[];
  format: (v: number) => string;
  /** Adds a total line to the tooltip. */
  total?: boolean;
}

const AXIS = {
  tickLine: false,
  axisLine: false,
  tick: { fontSize: 11, fill: "hsl(var(--muted-foreground))" },
  tickMargin: 8,
} as const;
const GRID = "hsl(var(--border))";
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };
const tick = (v: number) => Number(v.toFixed(2)).toLocaleString();

function Swatch({ color }: { color: string }) {
  return <span className="size-2.5 shrink-0 rounded-[3px] ring-1 ring-inset ring-black/15" style={{ background: color }} />;
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((s) => (
        <li key={s.name} className="flex items-center gap-1.5">
          <Swatch color={s.color} /> {s.name}
        </li>
      ))}
    </ul>
  );
}

type TipProps<T> = Pick<ChartProps<T>, "series" | "format" | "total"> & { active?: boolean; payload?: { payload: T }[] };

function Tip<T extends { title: string }>({ active, payload, series, format, total }: TipProps<T>) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const lines = series.map((s) => ({ ...s, v: s.value(row) })).filter((s) => s.v !== null && (series.length === 1 || s.v > 0));
  return (
    <div className="min-w-40 rounded-lg border bg-popover/95 px-3 py-2 text-xs text-popover-foreground shadow-lg backdrop-blur">
      <div className="mb-1.5 text-muted-foreground">{row.title}</div>
      {lines.length === 0 && <div>Nothing recorded</div>}
      {lines.map((s) => (
        <div key={s.key} className="flex items-center gap-2 py-0.5">
          <Swatch color={s.color} />
          <span className="text-muted-foreground">{s.name}</span>
          <span className="ml-auto pl-4 font-semibold tabular-nums">{format(s.v!)}</span>
        </div>
      ))}
      {total && lines.length > 1 && (
        <div className="mt-1 flex justify-between border-t pt-1.5 font-semibold tabular-nums">
          <span>Total</span>
          <span>{format(lines.reduce((a, s) => a + s.v!, 0))}</span>
        </div>
      )}
    </div>
  );
}

/** Stacked columns: a 2 px gap between parts, and only the top one rounded. */
export function StackedBars<T extends { label: string; title: string }>({ data, series, format, total = true, whole = false }: ChartProps<T> & { /** Counts: no decimals on the axis. */ whole?: boolean }) {
  const segment = (i: number) =>
    function Segment(p: { x?: number; y?: number; width?: number; height?: number; payload?: T }) {
      const { x = 0, width: w = 0, payload } = p;
      let { y = 0, height: h = 0 } = p;
      if (!payload || h <= 0) return <g />;
      const top = !series.slice(i + 1).some((s) => (s.value(payload) ?? 0) > 0);
      if (!top && h > 3) {
        y += 2;
        h -= 2;
      }
      const r = top ? Math.min(4, h, w / 2) : 0;
      const pale = /^#[0-9a-f]{6}$/.test(series[i].color) && isPale(series[i].color); // needs an edge to be seen
      return (
        <path
          d={`M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`}
          fill={series[i].color}
          stroke={pale ? "#94a3b8" : undefined}
        />
      );
    };
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={MARGIN}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" minTickGap={16} {...AXIS} />
        <YAxis width={44} tickFormatter={tick} allowDecimals={!whole} {...AXIS} />
        <Tooltip cursor={{ fill: "hsl(var(--muted))", opacity: 0.7 }} content={<Tip series={series} format={format} total={total} />} />
        {series.map((s, i) => (
          <Bar key={s.key} name={s.name} dataKey={(row: T) => s.value(row) ?? 0} stackId="a" maxBarSize={24} shape={segment(i)} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function TrendArea<T extends { label: string; title: string }>({ data, series, format }: ChartProps<T>) {
  const id = useId();
  const [s] = series;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={MARGIN}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={s.color} stopOpacity={0.22} />
            <stop offset="1" stopColor={s.color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="label" minTickGap={16} {...AXIS} />
        <YAxis width={44} tickFormatter={tick} {...AXIS} />
        <Tooltip cursor={{ stroke: "hsl(var(--muted-foreground))", strokeWidth: 1 }} content={<Tip series={series} format={format} />} />
        <Area
          name={s.name}
          type="monotone"
          dataKey={(row: T) => s.value(row)}
          stroke={s.color}
          strokeWidth={2}
          fill={`url(#${id})`}
          connectNulls
          dot={{ r: 4, fill: s.color, fillOpacity: 1, stroke: "hsl(var(--card))", strokeWidth: 2 }}
          activeDot={{ r: 5, stroke: "hsl(var(--card))", strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** Small columns under a headline number; the current period is highlighted. */
export function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values);
  const shown = values.slice(-30);
  if (!(max > 0)) return <div className="h-9" />;
  return (
    <div aria-hidden className="flex h-9 items-end gap-[2px]">
      {shown.map((v, i) => (
        <span
          key={i}
          className="min-w-0 max-w-6 flex-1 rounded-t-[2px]"
          style={{ height: `${Math.max(v > 0 ? 8 : 3, (v / max) * 100)}%`, background: i === shown.length - 1 ? ACTIVITY : v > 0 ? ACTIVITY_SOFT : "hsl(var(--border))" }}
        />
      ))}
    </div>
  );
}

export function ChartCard({ title, description, legend, empty, className, children }: {
  title: string;
  description: string;
  legend?: { name: string; color: string }[];
  /** Shown in place of the chart. */
  empty?: string | false;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader className="space-y-1 pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
        {legend && !empty && <div className="pt-1.5"><Legend items={legend} /></div>}
      </CardHeader>
      <CardContent className="relative min-h-64 flex-1">
        <div className="absolute inset-x-6 bottom-6 top-0">
        {empty ? <div className="flex h-full items-center justify-center rounded-lg bg-muted/40 px-6 text-center text-sm text-muted-foreground">{empty}</div> : children}
        </div>
      </CardContent>
    </Card>
  );
}
