"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import axios from "axios";
import { API_CONFIG } from "@/configs";
import { PageHeader } from "@/components/page-header";
import { ErrorAlert } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface Cobot {
  reference: string;
  ipAddress: string;
}

const IP_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;

const UpdateCobotIp = () => {
  const router = useRouter();
  const params = useParams();
  const { reference } = params as { reference?: string };
  const decodedRef = reference ? decodeURIComponent(reference) : "";
  const [ipAddress, setIpAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState({ ipAddress: true });

  useEffect(() => {
    const fetchCobot = async () => {
      if (!reference) {
        setError("No cobot reference specified.");
        setFetching(false);
        return;
      }
      try {
        const token = localStorage.getItem("access_token");
        if (!token) {
          router.push("/signin");
          return;
        }
        const res = await axios.get<Cobot>(
          `${API_CONFIG.API_URL}/cobots/${reference}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setIpAddress(res.data.ipAddress);
        setError(null);
      } catch {
        setError("Failed to fetch cobot details.");
      } finally {
        setFetching(false);
      }
    };
    fetchCobot();
  }, [reference, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validIp = IP_REGEX.test(ipAddress);
    setValidation({ ipAddress: validIp });
    if (!validIp) return;

    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setError("You must be logged in to update a cobot.");
        setLoading(false);
        return;
      }
      await axios.post(
        `${API_CONFIG.API_URL}/cobots/${reference}/ip`,
        { ipAddress },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      router.push("/cobots");
    } catch (err: any) {
      let errorMessage = "Failed to update IP address. Please try again.";
      if (err.response) {
        errorMessage = err.response.data.message || errorMessage;
        if (err.response.status === 401) {
          localStorage.removeItem("access_token");
          router.push("/signin");
          return;
        }
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="-ml-3 mb-2">
        <Link href="/cobots">
          <ArrowLeft /> Back to cobots
        </Link>
      </Button>
      <PageHeader
        title="Edit IP address"
        description={
          <>
            Network settings for{" "}
            <span className="font-medium text-foreground">{decodedRef}</span>
          </>
        }
      />

      <Card>
        <form onSubmit={handleSubmit} noValidate>
          <CardHeader>
            <CardTitle>Controller address</CardTitle>
            <CardDescription>
              Make sure the robot is reachable at the new address before
              saving.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {error && <ErrorAlert message={error} />}
            <div className="max-w-xs space-y-2">
              <Label htmlFor="ipAddress">IP address</Label>
              {fetching ? (
                <Skeleton className="h-9 w-full" />
              ) : (
                <Input
                  id="ipAddress"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                  placeholder="192.168.1.10"
                  className="font-mono"
                  aria-invalid={!validation.ipAddress}
                  autoFocus
                />
              )}
              {!validation.ipAddress && (
                <p className="text-xs text-destructive">
                  Enter a valid IPv4 address.
                </p>
              )}
            </div>
          </CardContent>
          <Separator />
          <CardFooter className="justify-end gap-2 pt-6">
            <Button asChild variant="outline">
              <Link href="/cobots">Cancel</Link>
            </Button>
            <Button type="submit" disabled={loading || fetching}>
              {loading ? <Loader2 className="animate-spin" /> : <Save />}
              {loading ? "Saving…" : "Save changes"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};

export default UpdateCobotIp;
