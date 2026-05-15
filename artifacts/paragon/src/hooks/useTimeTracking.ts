import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { credentials: "include", ...init });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<T>;
}

export type TimeSummary = {
  allTimeSeconds: number;
  ytdSeconds: number;
  thisMonthSeconds: number;
  allTimeSavingsSeconds: number;
  supportMinutes: number;
  featureBreakdown: { page: string; label: string; seconds: number }[];
  monthlyTrend: { month: string; seconds: number }[];
};

export type TimeEntry = {
  id: number;
  loggedByUserId: string;
  groupId: number | null;
  groupName: string | null;
  date: string;
  durationMinutes: number;
  category: string;
  description: string | null;
  createdAt: string;
};

export function useTimeSummary() {
  return useQuery<TimeSummary>({
    queryKey: ["time", "summary"],
    queryFn: () => apiFetch("/api/time/summary"),
    staleTime: 30_000,
  });
}

export function useTimeEntries() {
  return useQuery<TimeEntry[]>({
    queryKey: ["time", "entries"],
    queryFn: () => apiFetch("/api/time/entries"),
  });
}

export function useCreateTimeEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Omit<TimeEntry, "id" | "loggedByUserId" | "createdAt">) =>
      apiFetch("/api/time/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["time"] }),
  });
}

export function useDeleteTimeEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/time/entries/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["time"] }),
  });
}

export function fmtHours(seconds: number): string {
  const h = seconds / 3600;
  if (h >= 1000) return `${Math.round(h).toLocaleString()}h`;
  if (h >= 100) return `${Math.round(h)}h`;
  if (h >= 10) return `${h.toFixed(1)}h`;
  return `${h.toFixed(1)}h`;
}

export function fmtHoursLong(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
