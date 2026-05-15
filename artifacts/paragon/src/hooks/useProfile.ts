import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@clerk/react";

export type UserRole = "broker" | "account_manager" | "rep" | "admin";

export type AgencyBrand = {
  id: number;
  name: string;
  logoDataUrl: string | null;
  brandPrimary: string | null;
  brandSecondary: string | null;
};

export type UserProfile = {
  id: number;
  clerkUserId: string;
  role: UserRole;
  name: string | null;
  email: string | null;
  territory: string | null;
  assignedRepId: string | null;
  agencyId: number | null;
  agencyName: string | null;
  agencyLogoUrl: string | null;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
  agency: AgencyBrand | null;
};

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}/api${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return res.json();
}

export function useProfile() {
  const { isSignedIn } = useUser();
  return useQuery<UserProfile>({
    queryKey: ["profile", "me"],
    queryFn: () => apiFetch("/profiles/me"),
    enabled: !!isSignedIn,
    staleTime: 5 * 60 * 1000,
  });
}

export function useIsAdmin() {
  const { data } = useProfile();
  return data?.role === "admin";
}

export function useIsRep() {
  const { data } = useProfile();
  return data?.role === "rep" || data?.role === "admin";
}

export function useAdminUsers() {
  const isAdmin = useIsAdmin();
  return useQuery<UserProfile[]>({
    queryKey: ["admin", "users"],
    queryFn: () => apiFetch("/admin/users"),
    enabled: isAdmin,
  });
}

export function useRepDashboard() {
  const isRep = useIsRep();
  return useQuery({
    queryKey: ["rep", "dashboard"],
    queryFn: () => apiFetch("/rep/dashboard"),
    enabled: isRep,
  });
}

export function useRepPipeline() {
  const isRep = useIsRep();
  return useQuery({
    queryKey: ["rep", "pipeline"],
    queryFn: () => apiFetch("/rep/pipeline"),
    enabled: isRep,
  });
}

export function useRepFlags() {
  const isRep = useIsRep();
  return useQuery({
    queryKey: ["rep", "flags"],
    queryFn: () => apiFetch("/rep/flags"),
    enabled: isRep,
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clerkUserId, data }: { clerkUserId: string; data: Partial<Pick<UserProfile, "role" | "territory" | "assignedRepId">> }) =>
      apiFetch(`/admin/users/${clerkUserId}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
      qc.invalidateQueries({ queryKey: ["rep"] });
    },
  });
}
