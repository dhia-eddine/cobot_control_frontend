import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GlueEvent } from "@/hooks/useGlue";
import { glueName, type GlueColor } from "@/lib/paint/colors";
import { formatVolume } from "@/lib/paint/deposit";

export const when = (d: string | Date) => new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function Dot({ color }: { color: string }) {
  return <span className="size-3 shrink-0 rounded-full border border-black/15" style={{ background: color }} />;
}

/** Refills and level corrections. `names` adds a column saying which glue. */
export default function GlueHistory({ events, names }: { events: GlueEvent[]; names?: GlueColor[] }) {
  return (
    <div className="max-h-96 overflow-auto rounded-[4px] bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {names && <TableHead className="pl-4">Glue</TableHead>}
            <TableHead className={names ? undefined : "pl-4"}>Action</TableHead>
            <TableHead className="text-right">Change</TableHead>
            <TableHead className="text-right">Level after</TableHead>
            <TableHead className="pr-4 text-right">Date</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((h) => (
            <TableRow key={h.id}>
              {names && (
                <TableCell className="pl-4 font-medium">
                  <span className="flex items-center gap-2">
                    <Dot color={h.color} />
                    {glueName(h.color, names)}
                  </span>
                </TableCell>
              )}
              <TableCell className={names ? "text-muted-foreground" : "pl-4 text-muted-foreground"}>{h.kind === "refill" ? "Refill" : "Level set"}</TableCell>
              <TableCell className="text-right tabular-nums">
                {h.amount >= 0 ? "+" : "−"}
                {formatVolume(Math.abs(h.amount))}
              </TableCell>
              <TableCell className="text-right tabular-nums">{formatVolume(h.levelAfter)}</TableCell>
              <TableCell className="whitespace-nowrap pr-4 text-right text-muted-foreground">{when(h.createdAt)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
