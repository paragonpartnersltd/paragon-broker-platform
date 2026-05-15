const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API_BASE = `${BASE}/api`;

export type SelectedPlanRef = {
  quoteAnalysisId: number;
  coverageType: string;
  planNumber: number;
  role: string;
  planLabel?: string;
};

export type GuideSections = {
  termsAndDefinitions: boolean;
  importantItems: boolean;
  legalNotices: boolean;
  contactPage: boolean;
  notesPage: boolean;
};

export type CarrierContact = {
  carrierName: string;
  phone: string;
  groupNumber: string;
  website: string;
  memberServices: string;
  sameAsPrevious: boolean;
};

export type CarrierContacts = Record<string, CarrierContact>;

export type GuideDocument = {
  id: string;
  category: "benefit_summary" | "rates" | "other";
  fileName: string;
  dataUrl: string;
  addedAt: string;
};

export type BenefitGuide = {
  id: number;
  quoteAnalysisId: number | null;
  groupId: number | null;
  title: string;
  planYear: string | null;
  employerName: string | null;
  effectiveDate: string | null;
  companyLogoDataUrl: string | null;
  brokerName: string | null;
  brokerEmail: string | null;
  brokerPhone: string | null;
  brokerageName: string | null;
  waitingPeriod: string | null;
  terminationRule: string | null;
  eligibleHours: string | null;
  openEnrollmentInfo: string | null;
  selectedPlans: SelectedPlanRef[];
  carrierContacts: CarrierContacts;
  includeSections: GuideSections;
  documents: GuideDocument[];
  status: string;
  brokerUserId: string;
  createdAt: string;
  updatedAt: string;
};

export type BenefitGuidePayload = Partial<Omit<BenefitGuide, "id" | "brokerUserId" | "createdAt" | "updatedAt">>;

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || "Request failed");
  }
  if (res.status === 204) return null;
  return res.json();
}

export async function listBenefitGuides(): Promise<BenefitGuide[]> {
  return apiFetch("/benefit-guides");
}

export async function getBenefitGuide(id: number): Promise<BenefitGuide> {
  return apiFetch(`/benefit-guides/${id}`);
}

export async function createBenefitGuide(data: BenefitGuidePayload): Promise<BenefitGuide> {
  return apiFetch("/benefit-guides", { method: "POST", body: JSON.stringify(data) });
}

export async function updateBenefitGuide(id: number, data: BenefitGuidePayload): Promise<BenefitGuide> {
  return apiFetch(`/benefit-guides/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export async function deleteBenefitGuide(id: number): Promise<void> {
  await apiFetch(`/benefit-guides/${id}`, { method: "DELETE" });
}
