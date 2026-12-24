import { ShieldCheck, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function RoleBadge({ role }: { role: "admin" | "operator" }) {
  return role === "admin" ? (
    <Badge>
      <ShieldCheck /> Administrator
    </Badge>
  ) : (
    <Badge variant="secondary">
      <Wrench /> Operator
    </Badge>
  );
}
