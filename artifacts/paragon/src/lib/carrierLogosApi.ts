import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const API = `${BASE}/api`;

export interface CarrierLogo {
  id: number;
  carrierName: string;
  logoDataUrl: string;
  createdAt: string;
  updatedAt: string;
}

async function fetchCarrierLogos(): Promise<CarrierLogo[]> {
  const res = await fetch(`${API}/carrier-logos`);
  if (!res.ok) throw new Error("Failed to fetch carrier logos");
  return res.json();
}

async function upsertCarrierLogo(data: { carrierName: string; logoDataUrl: string }): Promise<CarrierLogo> {
  const res = await fetch(`${API}/carrier-logos`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to save carrier logo");
  return res.json();
}

async function deleteCarrierLogo(id: number): Promise<void> {
  const res = await fetch(`${API}/carrier-logos/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete carrier logo");
}

// Normalize carrier name for matching
function normalize(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Hardcoded aliases: legal subsidiary names → preferred brand name stored in the logo bank.
// Keys are normalized (lowercase, alphanumeric only). Values are the exact brand names.
const CARRIER_ALIASES: Record<string, string> = {
  // BCBS Arizona
  "bcbsaz": "BlueCross BlueShield of Arizona",
  "bcbsofaz": "BlueCross BlueShield of Arizona",
  "bcbsarizona": "BlueCross BlueShield of Arizona",
  "bcbsofarizona": "BlueCross BlueShield of Arizona",
  "bluecrossbluesshieldaz": "BlueCross BlueShield of Arizona",
  "bluecrossbluesshieldarizona": "BlueCross BlueShield of Arizona",
  "bluecrossofarizona": "BlueCross BlueShield of Arizona",
  "bcbsazblueadvantage": "BlueCross BlueShield of Arizona",
  // Unum subsidiaries
  "starmountlifeinsurancecompany": "Unum",
  "starmountlife": "Unum",
  "firstreliancestandard": "Unum",
  // Mutual of Omaha subsidiaries
  "unitedofomahalifeinsurancecompany": "Mutual of Omaha",
  "unitedofomaha": "Mutual of Omaha",
  "unitedworldlifeinsurancecompany": "Mutual of Omaha",
  // Lincoln Financial Group subsidiaries
  "thelincolnnationallifeinsurancecompany": "Lincoln Financial Group",
  "lincolnnationallifeinsurancecompany": "Lincoln Financial Group",
  "lincolnnational": "Lincoln Financial Group",
  "lincolnlife": "Lincoln Financial Group",
  "lincolnfinancial": "Lincoln Financial Group",
  // Principal Financial Group subsidiaries
  "principallifeinsurancecompany": "Principal Financial Group",
  "principallife": "Principal Financial Group",
  "principalfinancialgroup": "Principal Financial Group",
  "principal": "Principal Financial Group",
  // UnitedHealthcare — short abbreviations that don't substring-match the full brand name
  "uhc": "UnitedHealthcare",
  "uhcg": "UnitedHealthcare",
  "unitedhealthgroup": "UnitedHealthcare",
  "unitedhealth": "UnitedHealthcare",
  "unitedhc": "UnitedHealthcare",
  "oxfordhealth": "UnitedHealthcare",
  "unitedhealthcareinsurance": "UnitedHealthcare",
  "unitedhealthcarecommunityplan": "UnitedHealthcare",
  "unitedhealthcaremedicare": "UnitedHealthcare",
  "unitedhealthcarerenewal": "UnitedHealthcare",
  "unitedhealthcarerenewals": "UnitedHealthcare",
  "unitedhealthcarerenewalplan": "UnitedHealthcare",
  "unitedhealthcaremedical": "UnitedHealthcare",
  "unitedhealthcaredental": "UnitedHealthcare",
  "unitedhealthcarevision": "UnitedHealthcare",
  "unitedhealthcarebenefits": "UnitedHealthcare",
  "unitedhealthcareinsurancecompany": "UnitedHealthcare",
  "unitedhealthcareinsurancecompanyinc": "UnitedHealthcare",
  "unitedhealthcareinsuranceco": "UnitedHealthcare",
  "uhcinsurance": "UnitedHealthcare",
  "uhcmedica": "UnitedHealthcare",
  // Delta Dental — AI sometimes parses "dual coverage" language as the carrier name
  "dualdental": "Delta Dental",
  "deltadentaldual": "Delta Dental",
  "deltadentaldualcoverage": "Delta Dental",
  "deltadentalpremier": "Delta Dental",
  "deltadentalppodental": "Delta Dental",
  "deltadentalofarizona": "Delta Dental",
  "deltadentalofcalifornia": "Delta Dental",
  "deltadentalofcolorado": "Delta Dental",
  "deltadentalofnewjersey": "Delta Dental",
  "deltadentalofpennsylvania": "Delta Dental",
  "deltadentaloftexas": "Delta Dental",
  "deltadentalofwashington": "Delta Dental",
};

export function useCarrierLogos() {
  const { data = [] } = useQuery<CarrierLogo[]>({
    queryKey: ["carrier-logos"],
    queryFn: fetchCarrierLogos,
    staleTime: 5 * 60 * 1000,
  });

  function resolveAlias(carrierName: string): string {
    const n = normalize(carrierName);
    // Exact alias match
    if (CARRIER_ALIASES[n]) return CARRIER_ALIASES[n];
    // Partial alias match: if the normalized input contains an alias key
    for (const [key, brand] of Object.entries(CARRIER_ALIASES)) {
      if (n.includes(key) || key.includes(n)) return brand;
    }
    return carrierName;
  }

  function carrierCandidates(carrierName: string): string[] {
    const candidates = new Set<string>();
    const resolved = resolveAlias(carrierName);
    const normalized = normalize(carrierName);
    const normalizedResolved = normalize(resolved);
    candidates.add(carrierName);
    candidates.add(resolved);
    candidates.add(normalized);
    candidates.add(normalizedResolved);
    if (normalized.includes("uhc") || normalizedResolved.includes("uhc")) {
      candidates.add("UnitedHealthcare");
      candidates.add("UHC");
    }
    if (normalized.includes("unitedhealth") || normalizedResolved.includes("unitedhealth")) {
      candidates.add("UnitedHealthcare");
    }
    return [...candidates].filter(Boolean);
  }

  function findLogoMatch(carrierName: string): CarrierLogo | undefined {
    if (!carrierName?.trim()) return undefined;
    const candidates = carrierCandidates(carrierName);
    let match = data.find((logo) => {
      const ln = normalize(logo.carrierName);
      return candidates.some((candidate) => {
        const cn = normalize(candidate);
        return ln === cn || cn.includes(ln) || ln.includes(cn);
      });
    });
    // Banner Health is a Banner|Aetna partnership — fall back to the Aetna logo
    if (!match && candidates.some((candidate) => normalize(candidate).includes("banner"))) {
      match = data.find(l => normalize(l.carrierName) === "aetna");
    }
    return match;
  }

  function getLogoUrl(carrierName: string): string | null {
    return findLogoMatch(carrierName)?.logoDataUrl ?? null;
  }

  /** Returns the stored brand name from the logo bank if there is a match,
   *  falling back to the alias-resolved name, then the original parsed name.
   *  Prevents verbose legal names like "Starmount Life Insurance Company"
   *  from appearing when the carrier should display as "Unum". */
  function getCanonicalCarrierName(parsed: string): string {
    if (!parsed?.trim()) return parsed;
    const alias = resolveAlias(parsed);
    return findLogoMatch(alias)?.carrierName ?? alias;
  }

  return { logos: data, getLogoUrl, getCanonicalCarrierName };
}

export function useCarrierLogoMutations() {
  const queryClient = useQueryClient();

  const upsert = useMutation({
    mutationFn: upsertCarrierLogo,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["carrier-logos"] }),
  });

  const remove = useMutation({
    mutationFn: deleteCarrierLogo,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["carrier-logos"] }),
  });

  return { upsert, remove };
}
