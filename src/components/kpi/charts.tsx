"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  tick: { fontSize: 12, fill: "hsl(var(--muted-foreground))" },
  tickMargin: 8,
} as const;
const GRID = "hsl(var(--border))";
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };
const tick = (v: number) => Number(v.toFixed(2)).toLocaleString();

function Swatch({ color }: { color: string }) {
  return <span className="size-2.5 shrink-0 rounded-[3px] ring-1 ring-inset ring-foreground/25" style={{ background: color }} />;
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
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
    <div className="min-w-40 rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-lg">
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
      return (
        <path
          d={`M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`}
          fill={series[i].color}
          stroke="hsl(var(--foreground) / 0.25)" // white glue on a white page, black glue on a black one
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
    <Card className={cn("flex flex-col border-0", className)}>
      <CardHeader className="space-y-1 pb-4 sm:px-7 sm:pt-7">
        <CardTitle className="type-wide text-2xl font-extrabold">{title}</CardTitle>
        <CardDescription className="text-base">{description}</CardDescription>
        {legend && !empty && <div className="pt-1.5"><Legend items={legend} /></div>}
      </CardHeader>
      <CardContent className="relative min-h-72 flex-1">
        <div className="absolute inset-x-5 bottom-5 top-0 sm:inset-x-7 sm:bottom-7">
        {empty ? <div className="flex h-full items-center justify-center rounded-md bg-muted px-6 text-center text-sm text-muted-foreground">{empty}</div> : children}
        </div>
      </CardContent>
    </Card>
  );
}
