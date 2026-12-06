"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";

type Account = { user?: { name?: string | null; email?: string | null } } | null;

/** The signed-in Google account, from Auth.js's own session endpoint. */
export function useAccount() {
  return useQuery({ queryKey: ["account"], queryFn: () => apiRequest<Account>("/api/auth/session"), staleTime: 5 * 60_000 });
}
