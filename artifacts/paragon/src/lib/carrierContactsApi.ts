import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";

const BASE = import.meta.env.VITE_API_URL ?? "";

export interface CarrierContact {
  id: number;
  carrierName: string;
  contactName: string | null;
  email: string;
  department: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

async function apiFetch(url: string, options: RequestInit = {}, token?: string | null) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok && res.status !== 204) throw new Error(await res.text());
  if (res.status === 204) return null;
  return res.json();
}

export function useCarrierContacts(carrier?: string) {
  const { getToken } = useAuth();
  return useQuery<CarrierContact[]>({
    queryKey: ["carrier-contacts", carrier ?? "all"],
    queryFn: async () => {
      const token = await getToken();
      const url = carrier
        ? `${BASE}/api/carrier-contacts?carrier=${encodeURIComponent(carrier)}`
        : `${BASE}/api/carrier-contacts`;
      return apiFetch(url, {}, token);
    },
  });
}

export function useCarrierContactMutations() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["carrier-contacts"] });

  const create = useMutation({
    mutationFn: async (data: Omit<CarrierContact, "id" | "createdAt" | "updatedAt">) => {
      const token = await getToken();
      return apiFetch(`${BASE}/api/carrier-contacts`, { method: "POST", body: JSON.stringify(data) }, token);
    },
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: async ({ id, ...data }: Partial<Omit<CarrierContact, "createdAt" | "updatedAt">> & { id: number }) => {
      const token = await getToken();
      return apiFetch(`${BASE}/api/carrier-contacts/${id}`, { method: "PUT", body: JSON.stringify(data) }, token);
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const token = await getToken();
      return apiFetch(`${BASE}/api/carrier-contacts/${id}`, { method: "DELETE" }, token);
    },
    onSuccess: invalidate,
  });

  return { create, update, remove };
}
