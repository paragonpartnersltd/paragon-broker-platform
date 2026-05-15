import { salesRepository } from "../repositories/salesRepository";
import { groupRepository } from "../repositories/groupRepository";
import { salesAnalysesTable } from "@workspace/db";

type SaleRow = typeof salesAnalysesTable.$inferSelect;

function serialize(s: SaleRow, groupName: string) {
  return {
    id: s.id,
    groupId: s.groupId,
    groupName,
    title: s.title,
    renewalCarrier: s.renewalCarrier,
    renewalPremium: s.renewalPremium != null ? parseFloat(s.renewalPremium) : null,
    alternativeCarrier: s.alternativeCarrier ?? null,
    alternativePremium: s.alternativePremium != null ? parseFloat(s.alternativePremium) : null,
    memberCount: s.memberCount ?? null,
    savings: s.savings != null ? parseFloat(s.savings) : null,
    notes: s.notes ?? null,
    brokerUserId: s.brokerUserId,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

function computeSavings(renewalPremium?: number | null, alternativePremium?: number | null) {
  if (renewalPremium != null && alternativePremium != null) {
    return renewalPremium - alternativePremium;
  }
  return null;
}

export const salesService = {
  async listSales(tenantId: string) {
    const rows = await salesRepository.findAll(tenantId);
    return rows.map((r) => serialize(r.sale, r.group?.name ?? "Unknown"));
  },

  async getSale(id: number, tenantId: string) {
    const row = await salesRepository.findById(id, tenantId);
    if (!row) return null;
    return serialize(row.sale, row.group?.name ?? "Unknown");
  },

  async createSale(
    tenantId: string,
    orgId: string | null,
    data: {
      groupId: number;
      title: string;
      renewalCarrier: string;
      renewalPremium?: number | null;
      alternativeCarrier?: string | null;
      alternativePremium?: number | null;
      memberCount?: number | null;
      notes?: string | null;
    }
  ) {
    const group = await groupRepository.findByIdAny(data.groupId);
    if (!group) return null;

    const savings = computeSavings(data.renewalPremium, data.alternativePremium);
    const sale = await salesRepository.create({
      ...data,
      renewalPremium: data.renewalPremium != null ? String(data.renewalPremium) : null,
      alternativePremium: data.alternativePremium != null ? String(data.alternativePremium) : null,
      savings: savings != null ? String(savings) : null,
      brokerUserId: tenantId,
      orgId: orgId ?? null,
    } as any);
    return serialize(sale, group.name);
  },

  async deleteSale(id: number, tenantId: string) {
    return salesRepository.delete(id, tenantId);
  },
};
