"use client";

import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api-client";

export interface GoogleStatus {
  status: "connected" | "needs_reauth";
  connectedEmail: string | null;
  lastEventFetchAt: string | null;
}

export interface GoogleCalendar {
  id: string;
  summary: string;
  primary: boolean;
  color: string;
  selected: boolean;
  accessRole: string;
}

export function useGoogleStatus() {
  return useQuery({ queryKey: ["google-status"], queryFn: () => apiRequest<GoogleStatus>("/api/google/status"), staleTime: 120_000, refetchOnWindowFocus: true });
}

export function useGoogleCalendars(enabled = true) {
  return useQuery({ queryKey: ["google-calendars"], queryFn: () => apiRequest<{ calendars: GoogleCalendar[] }>("/api/google/calendars"), enabled, staleTime: 120_000 });
}
