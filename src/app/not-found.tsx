import Link from "next/link";
import { WallWord } from "@/components/shell/WallWord";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main data-room="off" className="room-wall hatched-room min-h-dvh p-6 text-room-ink lg:p-10">
      <h1 className="sr-only">This page does not exist</h1>
      <WallWord text="No such page" max={260} className="h-[40dvh]" />
      <Button asChild size="lg" className="mt-8">
        <Link href="/cobots">Go to the robots</Link>
      </Button>
    </main>
  );
}
