"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

export interface Settings {
  timezone: string;
  defaultDurationMinutes: number;
  weekStart: number;
  defaultCalendarView: "day" | "week" | "month" | "list";
  theme: "system" | "light" | "dark";
  timeFormat: "12h" | "24h";
  selectedCalendarIds: string[];
  sidebarCollapsed: boolean;
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => apiRequest<{ settings: Settings }>("/api/settings") });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => apiRequest<{ settings: Settings }>("/api/settings", { method: "PATCH", body: JSON.stringify(patch) }),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: ["settings"] });
      const previous = client.getQueryData<{ settings: Settings }>(["settings"]);
      if (previous) client.setQueryData(["settings"], { settings: { ...previous.settings, ...patch } });
      return { previous };
    },
    onError: (error, _patch, context) => {
      if (context?.previous) client.setQueryData(["settings"], context.previous);
      toast.error(error.message);
    },
    onSuccess: (_data, patch) => {
      client.invalidateQueries({ queryKey: ["settings"] });
      if (patch.selectedCalendarIds) client.invalidateQueries({ queryKey: ["google-events"] });
      if (patch.theme) {
        localStorage.setItem("daymark-theme", patch.theme);
        document.documentElement.classList.remove("system", "light", "dark");
        document.documentElement.classList.add(patch.theme);
      }
    },
  });
}
