"use client";

import React, { useState } from "react";
import axios from "axios";
import { Loader2 } from "lucide-react";
import { API_CONFIG } from "@/configs";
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

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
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

  const authHeaders = () => ({
    Authorization: `Bearer ${localStorage.getItem("access_token")}`,
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    if (name === "email") setError(null);
  };

  const checkEmailExists = async (email: string) => {
    try {
      setCheckingEmail(true);
      const resp = await axios.get(
        `${API_CONFIG.API_URL}/users/check-email?email=${encodeURIComponent(
          email
        )}`,
        { headers: authHeaders() }
      );
      return resp.data.exists;
    } catch {
      return false; // If error, assume not exists for now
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
      if (!emailRegex.test(formData.email)) {
        setError("Please enter a valid email address.");
        return;
      }
      setSubmitting(true);
      if (await checkEmailExists(formData.email)) {
        setError("This email already exists. Please use a different email.");
        return;
      }

      const endpoint =
        formData.role === "admin"
          ? `${API_CONFIG.API_URL}/auth/admin/sign-up`
          : `${API_CONFIG.API_URL}/auth/sign-up`;

      const response = await axios.post(
        endpoint,
        {
          name: formData.name,
          email: formData.email,
          password: formData.password,
        },
        { headers: authHeaders() }
      );

      if (!response.data || !response.data.id) {
        throw new Error("User creation failed - invalid response data");
      }

      if (formData.role === "admin") {
        await axios.post(
          `${API_CONFIG.API_URL}/users/${response.data.id}/role`,
          { role: "admin" },
          { headers: authHeaders() }
        );
      }

      onUserCreated();
      close();
    } catch (err) {
      const errorMessage =
        (err as any)?.response?.data?.message ||
        (err as Error).message ||
        "Failed to create user. Please try again.";
      setError(errorMessage);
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
                  if (e.target.value && emailRegex.test(e.target.value)) {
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
                required
              />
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
