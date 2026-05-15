const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API = `${BASE}/api`;

async function apiFetch(path: string, init?: RequestInit) {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: isFormData
      ? (init?.headers ?? {})
      : { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let message = `API error ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {/* */}
    throw new Error(message);
  }
  if (res.status === 204) return null;
  return res.json();
}

export interface RfpCarrier {
  id: number;
  rfpSubmissionId: number;
  carrierName: string;
  carrierEmail: string | null;
  coverageTypes: string[];
  status: "pending" | "sent" | "received" | "quoted" | "declined";
  sentAt: string | null;
  receivedAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface RfpSubmission {
  id: number;
  brokerUserId: string;
  brokerName: string | null;
  brokerageName: string | null;
  groupId: number;
  groupName: string;
  title: string;
  coverageTypes: string[];
  effectiveDate: string | null;
  requestedCommission: string | null;
  emailSubject: string | null;
  emailMessage: string | null;
  documentNames: string[];
  status: "draft" | "sent" | "complete";
  carriers: RfpCarrier[];
  createdAt: string;
  updatedAt: string;
}

export interface RfpSendResult {
  rfp: RfpSubmission;
  graphEnabled: boolean;
  carriersSent: string[];
  carriersSkipped: string[];
  errors: string[];
}

export const RFP_CARRIER_STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  sent: "Sent",
  received: "Received",
  quoted: "Quoted",
  declined: "Declined",
};

export const RFP_CARRIER_STATUS_COLORS: Record<string, string> = {
  pending: "bg-slate-100 text-slate-600 border-slate-200",
  sent: "bg-blue-50 text-blue-700 border-blue-200",
  received: "bg-amber-50 text-amber-700 border-amber-200",
  quoted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  declined: "bg-red-50 text-red-600 border-red-200",
};

export const COMMON_CARRIERS_TAGGED: { name: string; types: ("medical" | "ancillary")[] }[] = [
  { name: "Aetna",                  types: ["medical", "ancillary"] },
  { name: "Anthem",                 types: ["medical", "ancillary"] },
  { name: "Blue Cross Blue Shield", types: ["medical"] },
  { name: "Cigna",                  types: ["medical", "ancillary"] },
  { name: "Humana",                 types: ["medical", "ancillary"] },
  { name: "Kaiser Permanente",      types: ["medical"] },
  { name: "UnitedHealthcare",       types: ["medical", "ancillary"] },
  { name: "MetLife",                types: ["ancillary"] },
  { name: "Principal",              types: ["ancillary"] },
  { name: "Sun Life",               types: ["ancillary"] },
  { name: "Unum",                   types: ["ancillary"] },
  { name: "Lincoln Financial",      types: ["ancillary"] },
  { name: "Guardian",               types: ["ancillary"] },
  { name: "Delta Dental",           types: ["ancillary"] },
  { name: "VSP Vision",             types: ["ancillary"] },
  { name: "Ameritas",               types: ["ancillary"] },
  { name: "Hartford Life",          types: ["ancillary"] },
  { name: "Mutual of Omaha",        types: ["ancillary"] },
  { name: "Reliance Standard",      types: ["ancillary"] },
  { name: "Standard Insurance",     types: ["ancillary"] },
];

export function getFilteredCarriers(hasMedical: boolean, hasAncillary: boolean): string[] {
  return COMMON_CARRIERS_TAGGED
    .filter(c => {
      if (hasMedical && hasAncillary) return true;
      if (hasMedical)   return c.types.includes("medical");
      if (hasAncillary) return c.types.includes("ancillary");
      return true;
    })
    .map(c => c.name);
}

export const COMMON_CARRIERS = COMMON_CARRIERS_TAGGED.map(c => c.name);

export const rfpApi = {
  list: (): Promise<RfpSubmission[]> => apiFetch("/rfp"),
  get: (id: number): Promise<RfpSubmission> => apiFetch(`/rfp/${id}`),
  create: (data: {
    groupId: number;
    groupName: string;
    title: string;
    coverageTypes: string[];
    effectiveDate?: string;
    brokerName?: string;
    brokerageName?: string;
    requestedCommission?: string;
    emailSubject?: string;
    emailMessage?: string;
    documentNames?: string[];
    carriers: { carrierName: string; carrierEmail?: string; coverageTypes?: string[] }[];
  }): Promise<RfpSubmission> => apiFetch("/rfp", { method: "POST", body: JSON.stringify(data) }),
  update: (id: number, data: Partial<RfpSubmission>): Promise<RfpSubmission> =>
    apiFetch(`/rfp/${id}`, { method: "PUT", body: JSON.stringify(data) }),

  send: (id: number, files: File[]): Promise<RfpSendResult> => {
    const form = new FormData();
    for (const file of files) {
      form.append("files", file, file.name);
    }
    return apiFetch(`/rfp/${id}/send`, { method: "POST", body: form });
  },

  updateCarrierStatus: (rfpId: number, carrierId: number, status: string, notes?: string): Promise<RfpCarrier> =>
    apiFetch(`/rfp/${rfpId}/carriers/${carrierId}`, { method: "PATCH", body: JSON.stringify({ status, notes }) }),
  delete: (id: number): Promise<null> =>
    apiFetch(`/rfp/${id}`, { method: "DELETE", headers: {} }),
};
