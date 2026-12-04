import { io } from "socket.io-client";

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env;
export const apiBase = env.VITE_API_URL?.replace(/\/$/, "") ?? "";
const storedToken = () => sessionStorage.getItem("erlmatador-access") ?? "";

export function apiFetch(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  const token = storedToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(apiBase + path, { ...options, headers });
}

export function connectSocket(overlay = false) {
  const params = new URLSearchParams(location.hash.slice(1));
  return io(apiBase || undefined, {
    auth: overlay ? { overlayToken: params.get("key") ?? "" } : { token: storedToken() },
  });
}
