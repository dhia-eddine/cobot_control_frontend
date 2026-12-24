"use client";

import React, { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { passwordProblem } from "@/lib/validation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorAlert } from "@/components/feedback/states";
import { RoleSelect } from "@/components/users/role-select";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface EditUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User | null;
  onUserUpdated: () => void;
}

interface UpdateUserDto {
  name: string;
  email: string;
  password?: string;
  role: "admin" | "operator";
}

export const EditUserModal: React.FC<EditUserModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUserUpdated,
}) => {
  const [formData, setFormData] = useState<UpdateUserDto>({
    name: "",
    email: "",
    password: "",
    role: "operator",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setFormData({
        name: currentUser.name,
        email: currentUser.email,
        password: "",
        role: currentUser.role,
      });
      setError(null);
    }
  }, [currentUser]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const problem = formData.password ? passwordProblem(formData.password) : null;
    if (problem) {
      setError(problem);
      return;
    }

    try {
      setError(null);
      setSubmitting(true);
      await api.post(`/users/${currentUser.id}`, {
        name: formData.name,
        email: formData.email,
        ...(formData.password ? { password: formData.password } : {}),
      });

      if (formData.role !== currentUser.role) {
        await api.post(`/users/${currentUser.id}/role`, { role: formData.role });
      }

      onUserUpdated();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to update user. Please try again."));
      console.error("Error updating user:", err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleUpdateUser} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>
              Update {currentUser?.name ?? "this user"}&apos;s account details.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-name">Name</Label>
              <Input
                id="edit-name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-email">Email</Label>
              <Input
                id="edit-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-password">New password</Label>
              <Input
                id="edit-password"
                type="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                autoComplete="new-password"
                placeholder="Leave empty to keep the current one"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-role">Role</Label>
              <RoleSelect
                id="edit-role"
                value={formData.role}
                onChange={(role) => setFormData({ ...formData, role })}
              />
            </div>
            {error && <ErrorAlert message={error} />}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
export default EditUserModal;
