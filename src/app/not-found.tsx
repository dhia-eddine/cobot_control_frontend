import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">This page does not exist</h1>
      <Button asChild>
        <Link href="/cobots">Go to the cobots</Link>
      </Button>
    </main>
  );
}
