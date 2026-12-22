"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function RoleSelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: "admin" | "operator";
  onChange: (role: "admin" | "operator") => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as "admin" | "operator")}>
      <SelectTrigger id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="operator">Operator — runs cobots</SelectItem>
        <SelectItem value="admin">Admin — also manages users</SelectItem>
      </SelectContent>
    </Select>
  );
}
