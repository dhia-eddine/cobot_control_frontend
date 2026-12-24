"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import api, { errorStatus } from "@/app/services/api";
import { clearToken, getSession, getToken, isJobRunning } from "@/lib/session";

/**
 * Sends the user to the sign-in page when there is no session or it has expired (the backend issues tokens valid
 * for 8 hours), instead of letting every request fail.
 *
 * - Before expiry: a timer fires at the token's `exp` time.
 * - Any request answered with 401 does the same.
 * - Not while an arm is moving: leaving the page would take the Stop button away. It waits for the job to end.
 */
export default function SessionGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [waiting, setWaiting] = useState(false);
  // The page appears once there is a session, so that nothing is asked of the backend without one
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;

    const leave = (expired: boolean) => {
      if (done) return;
      if (isJobRunning()) {
        setWaiting(true);
        clearTimeout(timer);
        timer = setTimeout(() => leave(expired), 1000);
        return;
      }
      done = true;
      setWaiting(false);
      // An expired token stays: it still stops an arm from the sign-in page. One that was refused while valid is useless.
      if (getSession()) clearToken();
      const next = window.location.pathname + window.location.search;
      router.replace(`/signin?${expired ? "expired=1&" : ""}next=${encodeURIComponent(next)}`);
    };

    const interceptor = api.interceptors.response.use(undefined, (error) => {
      if (errorStatus(error) === 401) leave(getToken() !== null); // no token: the user signed out
      return Promise.reject(error);
    });

    const session = getSession();
    if (!session) {
      leave(getToken() !== null);
    } else {
      setSignedIn(true);
      // setTimeout overflows above ~24.8 days; tokens here last hours.
      timer = setTimeout(() => leave(true), Math.min(session.exp * 1000 - Date.now(), 2 ** 31 - 1));
    }

    return () => {
      done = true;
      clearTimeout(timer);
      api.interceptors.response.eject(interceptor);
    };
  }, [router, pathname]);

  return (
    <>
      {signedIn && children}
      {waiting && (
        <div role="alert" className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-warning px-4 py-2 text-sm font-medium text-warning-foreground">
          <TriangleAlert className="size-4 shrink-0" />
          Your session has ended. You can still stop the robot; you will be asked to sign in when the job is over.
        </div>
      )}
    </>
  );
}
