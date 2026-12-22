"use client";

import React from "react";
import { Mail } from "lucide-react";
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
  hideId?: boolean;
}

const UserDetailsModal: React.FC<UserDetailsModalProps> = ({
  isOpen,
  onClose,
  user,
  hideId = false,
}) => {
  return (
    <Dialog open={isOpen && !!user} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{hideId ? "Your profile" : "User details"}</DialogTitle>
          <DialogDescription className="sr-only">
            Account information
          </DialogDescription>
        </DialogHeader>
        {user && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar className="size-14">
                <AvatarFallback className="bg-primary/10 text-lg text-primary">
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
              {!hideId && (
                <>
                  <dt className="text-muted-foreground">User ID</dt>
                  <dd className="font-mono">#{user.id}</dd>
                </>
              )}
            </dl>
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

export default UserDetailsModal;
