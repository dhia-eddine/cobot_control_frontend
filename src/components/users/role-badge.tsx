import { ShieldCheck, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function RoleBadge({ role }: { role: "admin" | "operator" }) {
  return role === "admin" ? (
    <Badge className="border-transparent bg-violet-500/10 text-violet-700">
      <ShieldCheck /> Admin
    </Badge>
  ) : (
    <Badge className="border-transparent bg-sky-500/10 text-sky-700">
      <Wrench /> Operator
    </Badge>
  );
}
