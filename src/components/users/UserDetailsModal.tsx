"use client";

import React, { useState } from "react";
import { CheckCircle2, KeyRound, Loader2, Mail } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { ErrorAlert } from "@/components/feedback/states";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setToken } from "@/lib/session";
import { passwordProblem } from "@/lib/validation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { RoleBadge } from "@/components/users/role-badge";
import { getInitials } from "@/hooks/use-current-user";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface UserDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  /** The signed-in user looking at their own account: they can change their password. */
  own?: boolean;
}

const UserDetailsModal: React.FC<UserDetailsModalProps> = ({
  isOpen,
  onClose,
  user,
  own = false,
}) => {
  return (
    <Dialog open={isOpen && !!user} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{own ? "Your profile" : "User details"}</DialogTitle>
          <DialogDescription className="sr-only">
            Account information
          </DialogDescription>
        </DialogHeader>
        {user && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar className="size-14">
                <AvatarFallback className="bg-foreground text-lg font-bold text-background">
                  {getInitials(user.name, user.email)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 space-y-1">
                <p className="truncate font-semibold">{user.name}</p>
                <RoleBadge role={user.role} />
              </div>
            </div>
            <Separator />
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="flex min-w-0 items-center gap-1.5">
                <Mail className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{user.email}</span>
              </dd>
              {!own && (
                <>
                  <dt className="text-muted-foreground">User ID</dt>
                  <dd className="font-mono">#{user.id}</dd>
                </>
              )}
            </dl>
            {own && <ChangePassword />}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <p className="flex items-center gap-2 text-sm text-success" role="status">
        <CheckCircle2 className="size-4" /> Your password was changed. You are signed out everywhere else.
      </p>
    );
  }
  if (!open) {
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <KeyRound /> Change password
      </Button>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = passwordProblem(next);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      // Ends every other session of this account; this one goes on with a new token
      const { data } = await api.post<{ access_token: string }>("/users/me/password", { currentPassword: current, newPassword: next });
      setToken(data.access_token);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, "Could not change the password. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border p-3">
      <div className="grid gap-1.5">
        <Label htmlFor="current-password">Current password</Label>
        <Input id="current-password" type="password" autoComplete="current-password" required autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="next-password">New password</Label>
        <Input id="next-password" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
        <p className="text-xs text-muted-foreground">At least 8 characters, with lowercase and uppercase letters, a digit and a symbol.</p>
      </div>
      {error && <ErrorAlert message={error} />}
      <Button type="submit" size="sm" className="justify-self-start" disabled={saving}>
        {saving && <Loader2 className="animate-spin" />} Save new password
      </Button>
    </form>
  );
}

export default UserDetailsModal;
