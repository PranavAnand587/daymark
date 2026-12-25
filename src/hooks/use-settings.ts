"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";
import type { WeekTemplate } from "@/lib/blocks";
import { applyTheme, currentTheme } from "@/lib/theme";

export interface Settings {
  timezone: string;
  defaultDurationMinutes: number;
  weekStart: number;
  defaultCalendarView: "day" | "week" | "month" | "list";
  theme: "system" | "light" | "dark";
  timeFormat: "12h" | "24h";
  selectedCalendarIds: string[];
  sidebarCollapsed: boolean;
  morningEmail: boolean;
  weekTemplate: WeekTemplate | null;
}

export function useSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: () => apiRequest<{ settings: Settings; morningEmailAvailable?: boolean }>("/api/settings") });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => apiRequest<{ settings: Settings }>("/api/settings", { method: "PATCH", body: JSON.stringify(patch) }),
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: ["settings"] });
      const previous = client.getQueryData<{ settings: Settings }>(["settings"]);
      if (previous) client.setQueryData(["settings"], { ...previous, settings: { ...previous.settings, ...patch } });
      const previousTheme = currentTheme();
      if (patch.theme) applyTheme(patch.theme);
      return { previous, previousTheme };
    },
    onError: (error, _patch, context) => {
      if (context?.previous) client.setQueryData(["settings"], context.previous);
      if (_patch.theme && context) applyTheme(context.previousTheme);
      toast.error(error.message);
    },
    onSuccess: (_data, patch) => {
      client.invalidateQueries({ queryKey: ["settings"] });
      if (patch.selectedCalendarIds) client.invalidateQueries({ queryKey: ["google-events"] });
    },
  });
}
