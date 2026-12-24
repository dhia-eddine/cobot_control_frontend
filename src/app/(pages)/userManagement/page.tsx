"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import CreateUserModal from "@/components/users/CreateUserModal";
import EditUserModal from "@/components/users/EditUserModal";
import UserDetailsModal from "@/components/users/UserDetailsModal";
import { RoleBadge } from "@/components/users/role-badge";
import api, { errorMessage, errorStatus } from "@/app/services/api";
import { getInitials } from "@/hooks/use-current-user";
import { Page } from "@/components/page-header";
import { PaginationBar } from "@/components/pagination-bar";
import { EmptyState, ErrorAlert } from "@/components/feedback/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface User {
  id: number;
  name: string;
  email: string;
  role: "admin" | "operator";
}

interface PaginationResponse {
  data: User[];
  page: number;
  firstPage: number;
  lastPage: number;
  total: number;
}

const UserManagement = () => {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [userDetailsModalOpen, setUserDetailsModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [pendingDelete, setPendingDelete] = useState<User | null>(null);

  const [page, setPage] = useState<number>(1);
  const [lastPage, setLastPage] = useState<number>(1);
  const [query, setQuery] = useState(""); // what was typed, once the typing stopped
  useEffect(() => {
    const id = setTimeout(() => {
      setQuery(searchTerm.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(id);
  }, [searchTerm]);

  const limit = 20;

  useEffect(() => {
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, page, query]);

  const fetchUsers = async () => {
    try {
      const response = await api.get<PaginationResponse>("/users", { params: { page, limit, search: query || undefined } });
      setUsers(response.data.data);
      setLastPage(response.data.lastPage);
      setTotal(response.data.total);
      setError(null);
    } catch (err) {
      if (errorStatus(err) === 403) {
        router.push("/cobots");
        return;
      }
      setError(errorMessage(err, "Failed to fetch users. Please try again later."));
      setUsers([]);
      setLastPage(1);
      console.warn("Error fetching users:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id: number) => {
    try {
      await api.delete(`/users/${id}`);
      setUsers((prev) => prev.filter((user) => user.id !== id));
      setTotal((t) => (t !== null ? t - 1 : t));
    } catch (err) {
      setError(errorMessage(err, "Failed to delete user. Please try again."));
      console.warn("Error deleting user:", err);
    } finally {
      setPendingDelete(null);
    }
  };

  const openEditModal = (user: User) => {
    setCurrentUser(user);
    setEditModalOpen(true);
  };

  const openUserDetailsModal = (user: User) => {
    setCurrentUser(user);
    setUserDetailsModalOpen(true);
  };

  return (
    <Page
      title="Users"
      description={total !== null && !query ? `${total} ${total === 1 ? "person" : "people"} can sign in.` : undefined}
      actions={
        <Button size="lg" onClick={() => setCreateModalOpen(true)}>
          <Plus /> Add a user
        </Button>
      }
    >
      {error && (
        <ErrorAlert
          message={error}
          onDismiss={() => setError(null)}
          className="mb-6"
        />
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b p-4">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search by name or email…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="divide-y">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            className="m-4 border-0"
            icon={<Users />}
            title={query ? "Nobody found" : "No users yet"}
            description={
              query
                ? `Nobody has “${query}” in their name or email address.`
                : "Add your first operator or administrator."
            }
            action={
              !query && (
                <Button onClick={() => setCreateModalOpen(true)}>
                  <Plus /> Add user
                </Button>
              )
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">User</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="w-12 pr-4">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="pl-4">
                    <button
                      className="flex items-center gap-3 text-left"
                      onClick={() => openUserDetailsModal(user)}
                    >
                      <Avatar>
                        <AvatarFallback className="bg-foreground font-bold text-background">
                          {getInitials(user.name, user.email)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0">
                        <span className="block truncate font-bold hover:underline">
                          {user.name}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground md:hidden">
                          {user.email}
                        </span>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {user.email}
                  </TableCell>
                  <TableCell>
                    <RoleBadge role={user.role} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${user.name}`}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => openUserDetailsModal(user)}
                        >
                          <Eye /> View details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => openEditModal(user)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setPendingDelete(user)}
                        >
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

      <CreateUserModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onUserCreated={fetchUsers}
      />

      <EditUserModal
        isOpen={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setCurrentUser(null);
        }}
        currentUser={currentUser}
        onUserUpdated={fetchUsers}
      />

      <UserDetailsModal
        isOpen={userDetailsModalOpen}
        onClose={() => {
          setUserDetailsModalOpen(false);
          setCurrentUser(null);
        }}
        user={currentUser}
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete?.email} will lose access immediately. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "destructive" })}
              onClick={() => pendingDelete && handleDeleteUser(pendingDelete.id)}
            >
              Delete user
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
};

export default UserManagement;
