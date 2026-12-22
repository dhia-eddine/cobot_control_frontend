"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios, { AxiosError } from "axios";
import { jwtDecode } from "jwt-decode";
import api from "@/app/services/api";

/**
 * Sends the user back to sign in when their token has expired (the backend
 * issues tokens valid for 2 hours) instead of letting every request fail with
 * "Request failed with status code 401".
 *
 * - Before expiry: a timer fires at the token's `exp` time.
 * - Any authenticated request answered with 401 does the same.
 */
let redirecting = false;

export default function SessionGuard() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    redirecting = false;

    const expire = () => {
      if (redirecting) return;
      redirecting = true;
      localStorage.removeItem("access_token");
      const next = window.location.pathname + window.location.search;
      router.replace(`/signin?expired=1&next=${encodeURIComponent(next)}`);
    };

    const onError = (error: AxiosError) => {
      const sentToken = String(
        error.config?.headers?.Authorization ?? ""
      ).startsWith("Bearer ");
      if (error.response?.status === 401 && sentToken) {
        expire();
      }
      return Promise.reject(error);
    };
    const ids = [
      axios.interceptors.response.use((r) => r, onError),
      api.interceptors.response.use((r) => r, onError),
    ];

    let timer: ReturnType<typeof setTimeout> | undefined;
    const token = localStorage.getItem("access_token");
    if (token) {
      try {
        const { exp } = jwtDecode<{ exp?: number }>(token);
        if (exp) {
          const ms = exp * 1000 - Date.now();
          if (ms <= 0) expire();
          // setTimeout overflows above ~24.8 days; tokens here last hours.
          else if (ms < 2 ** 31 - 1) timer = setTimeout(expire, ms);
        }
      } catch {
        expire(); // unreadable token
      }
    }

    return () => {
      axios.interceptors.response.eject(ids[0]);
      api.interceptors.response.eject(ids[1]);
      if (timer) clearTimeout(timer);
    };
  }, [router, pathname]);

  return null;
}
