"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import axios from "axios";
import { API_CONFIG } from "@/configs";
import { PageHeader } from "@/components/page-header";
import { ErrorAlert } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const IP_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;

const CreateCobot = () => {
  const router = useRouter();
  const [reference, setReference] = useState("");
  const [ipAddress, setIpAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validation, setValidation] = useState({
    reference: true,
    ipAddress: true,
  });

  useEffect(() => {
    if (!localStorage.getItem("access_token")) router.push("/signin");
  }, [router]);

  const validateForm = () => {
    const next = {
      reference: reference.trim() !== "",
      ipAddress: IP_REGEX.test(ipAddress),
    };
    setValidation(next);
    return next.reference && next.ipAddress;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setError("You must be logged in to create a cobot.");
        setLoading(false);
        return;
      }
      await axios.post(
        `${API_CONFIG.API_URL}/cobots`,
        { reference, ipAddress },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      router.push("/cobots");
    } catch (err: any) {
      let errorMessage = "Failed to create cobot. Please try again.";
      if (err.response) {
        console.error("Error response:", err.response.data);
        errorMessage = err.response.data.message || errorMessage;
        if (err.response.status === 401) {
          localStorage.removeItem("access_token");
          router.push("/signin");
          return;
        }
      }
      setError(errorMessage);
      console.error("Error creating cobot:", err);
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
        title="Add a cobot"
        description="Register a robot so you can control it and monitor its KPIs."
      />

      <Card>
        <form onSubmit={handleSubmit} noValidate>
          <CardHeader>
            <CardTitle>Robot details</CardTitle>
            <CardDescription>
              The reference must be unique. The IP address is used to reach
              the controller over RTDE.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {error && <ErrorAlert message={error} />}

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="reference">Reference</Label>
                <Input
                  id="reference"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. UR-10"
                  aria-invalid={!validation.reference}
                  autoFocus
                />
                {!validation.reference && (
                  <p className="text-xs text-destructive">
                    Reference name is required.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="ipAddress">IP address</Label>
                <Input
                  id="ipAddress"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                  placeholder="192.168.1.10"
                  className="font-mono"
                  aria-invalid={!validation.ipAddress}
                />
                {!validation.ipAddress && (
                  <p className="text-xs text-destructive">
                    Enter a valid IPv4 address.
                  </p>
                )}
              </div>
            </div>
          </CardContent>
          <Separator />
          <CardFooter className="justify-end gap-2 pt-6">
            <Button asChild variant="outline">
              <Link href="/cobots">Cancel</Link>
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="animate-spin" /> : <Save />}
              {loading ? "Creating…" : "Create cobot"}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
};

export default CreateCobot;
