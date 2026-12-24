import axios from "axios";
import { API_CONFIG } from "@/configs";
import { getToken } from "@/lib/session";

/** The backend. Adds the session to every request; SessionGuard handles the answer when it has expired. */
const api = axios.create({ baseURL: API_CONFIG.API_URL, timeout: 15_000 });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** What to tell the user about a failed request: the reason that the backend gave, or `fallback`. */
export function errorMessage(err: unknown, fallback: string): string {
  if (!axios.isAxiosError(err)) return fallback;
  if (!err.response) return "The backend does not answer. Check that it is running and try again.";
  const message: unknown = err.response.data?.message;
  if (Array.isArray(message)) return message.join(". ") + ".";
  // The text of a 500 says nothing to a user
  return typeof message === "string" && err.response.status < 500 ? message : fallback;
}

export const errorStatus = (err: unknown) => (axios.isAxiosError(err) ? err.response?.status : undefined);

export default api;
