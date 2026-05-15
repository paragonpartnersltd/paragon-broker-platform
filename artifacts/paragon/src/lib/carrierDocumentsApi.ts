import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";

const BASE = import.meta.env.VITE_API_URL ?? "";

export interface CarrierDocumentMeta {
  id: number;
  carrierName: string;
  title: string;
  category: string;
  fileName: string;
  mimeType: string;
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

export function useCarrierDocuments() {
  const { getToken } = useAuth();
  return useQuery<CarrierDocumentMeta[]>({
    queryKey: ["carrier-documents"],
    queryFn: async () => {
      const token = await getToken();
      return apiFetch(`${BASE}/api/carrier-documents`, {}, token);
    },
  });
}

export function useCarrierDocumentMutations() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["carrier-documents"] });

  const create = useMutation({
    mutationFn: async (data: {
      carrierName: string;
      title: string;
      category: string;
      fileName: string;
      mimeType: string;
      fileData: string;
      notes?: string | null;
    }) => {
      const token = await getToken();
      return apiFetch(`${BASE}/api/carrier-documents`, { method: "POST", body: JSON.stringify(data) }, token);
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const token = await getToken();
      return apiFetch(`${BASE}/api/carrier-documents/${id}`, { method: "DELETE" }, token);
    },
    onSuccess: invalidate,
  });

  return { create, remove };
}

export async function parseDocumentMeta(
  fileName: string,
  mimeType: string,
  token: string | null,
): Promise<{ carrierName: string; category: string; title: string }> {
  return apiFetch(
    `${BASE}/api/carrier-documents/parse-meta`,
    { method: "POST", body: JSON.stringify({ fileName, mimeType }) },
    token,
  );
}

export function downloadCarrierDocument(id: number, fileName: string, token: string | null) {
  const url = `${BASE}/api/carrier-documents/${id}/download`;
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  // For authenticated download we open in new tab; since all routes
  // are currently unauthed on GET we can use direct link
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
