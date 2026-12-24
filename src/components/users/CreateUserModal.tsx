"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import api, { errorMessage } from "@/app/services/api";
import { isEmail, passwordProblem } from "@/lib/validation";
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

interface CreateUserDto {
  name: string;
  email: string;
  password: string;
  role: "admin" | "operator";
}

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUserCreated: () => void;
}

const EMPTY: CreateUserDto = {
  name: "",
  email: "",
  password: "",
  role: "operator",
};

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  isOpen,
  onClose,
  onUserCreated,
}) => {
  const [formData, setFormData] = useState<CreateUserDto>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setError(null);
  };

  const checkEmailExists = async (email: string) => {
    try {
      setCheckingEmail(true);
      const { data } = await api.get<{ exists: boolean }>("/users/check-email", { params: { email } });
      return data.exists;
    } catch {
      return false; // creating the user checks it again
    } finally {
      setCheckingEmail(false);
    }
  };

  const close = () => {
    setFormData(EMPTY);
    setError(null);
    onClose();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      if (!isEmail(formData.email)) {
        setError("Please enter a valid email address.");
        return;
      }
      const problem = passwordProblem(formData.password);
      if (problem) {
        setError(problem);
        return;
      }
      setSubmitting(true);
      if (await checkEmailExists(formData.email)) {
        setError("This email already exists. Please use a different email.");
        return;
      }

      const { role, ...account } = formData;
      await api.post(role === "admin" ? "/auth/admin/sign-up" : "/auth/sign-up", account);
      onUserCreated();
      close();
    } catch (err) {
      setError(errorMessage(err, "Failed to create user. Please try again."));
      console.error("Error creating user:", err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleCreateUser} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Add user</DialogTitle>
            <DialogDescription>
              Create an account for a team member. They can change their
              password later.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="new-name">Name</Label>
              <Input
                id="new-name"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                placeholder="Jane Doe"
                required
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-email">Email</Label>
              <Input
                id="new-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                placeholder="jane@company.com"
                required
                onBlur={async (e) => {
                  if (isEmail(e.target.value)) {
                    if (await checkEmailExists(e.target.value)) {
                      setError("This email already exists.");
                    }
                  }
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-password">Password</Label>
              <Input
                id="new-password"
                type="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                autoComplete="new-password"
                aria-describedby="new-password-rules"
                required
              />
              <p id="new-password-rules" className="text-xs text-muted-foreground">
                At least 8 characters, with lowercase and uppercase letters, a digit and a symbol.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="new-role">Role</Label>
              <RoleSelect
                id="new-role"
                value={formData.role}
                onChange={(role) => setFormData({ ...formData, role })}
              />
            </div>
            {error && <ErrorAlert message={error} />}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!!error || checkingEmail || submitting}
            >
              {submitting && <Loader2 className="animate-spin" />}
              Create user
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
export default CreateUserModal;
