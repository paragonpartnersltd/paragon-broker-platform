import { commissionRepository } from "../repositories/commissionRepository";
import { groupRepository } from "../repositories/groupRepository";
import { commissionsTable } from "@workspace/db";

type CommissionRow = typeof commissionsTable.$inferSelect;

function serialize(c: CommissionRow, groupName: string) {
  return {
    id: c.id,
    groupId: c.groupId,
    groupName,
    carrier: c.carrier,
    amount: parseFloat(c.amount),
    status: c.status,
    period: c.period,
    paidAt: c.paidAt ?? null,
    notes: c.notes ?? null,
    brokerUserId: c.brokerUserId,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export const commissionService = {
  async getSummary(tenantId: string) {
    const all = await commissionRepository.findAllRaw(tenantId);
    const totalEarned = all
      .filter((c) => c.status === "earned")
      .reduce((s, c) => s + parseFloat(c.amount), 0);
    const totalPaid = all
      .filter((c) => c.status === "paid")
      .reduce((s, c) => s + parseFloat(c.amount), 0);
    const totalPending = all
      .filter((c) => c.status === "pending")
      .reduce((s, c) => s + parseFloat(c.amount), 0);

    const byCarrierMap: Record<string, number> = {};
    for (const c of all) {
      byCarrierMap[c.carrier] = (byCarrierMap[c.carrier] ?? 0) + parseFloat(c.amount);
    }
    const byCarrier = Object.entries(byCarrierMap).map(([carrier, total]) => ({ carrier, total }));

    return { totalEarned, totalPaid, totalPending, byCarrier };
  },

  async listCommissions(tenantId: string) {
    const rows = await commissionRepository.findAll(tenantId);
    return rows.map((r) => serialize(r.commission, r.group?.name ?? "Unknown"));
  },

  async createCommission(
    tenantId: string,
    orgId: string | null,
    data: { groupId: number; carrier: string; amount: number; status: string; period: string; notes?: string }
  ) {
    const group = await groupRepository.findByIdAny(data.groupId);
    if (!group) return null;
    const commission = await commissionRepository.create({
      ...data,
      amount: String(data.amount),
      brokerUserId: tenantId,
      orgId: orgId ?? null,
    } as any);
    return serialize(commission, group.name);
  },

  async updateCommission(
    id: number,
    tenantId: string,
    patch: { amount?: number; status?: string; paidAt?: string | null; notes?: string }
  ) {
    const updateData: Record<string, unknown> = {};
    if (patch.amount !== undefined) updateData["amount"] = String(patch.amount);
    if (patch.status !== undefined) updateData["status"] = patch.status;
    if (patch.paidAt !== undefined) updateData["paidAt"] = patch.paidAt;
    if (patch.notes !== undefined) updateData["notes"] = patch.notes;

    const commission = await commissionRepository.update(id, tenantId, updateData as any);
    if (!commission) return null;
    const group = await groupRepository.findByIdAny(commission.groupId);
    return serialize(commission, group?.name ?? "Unknown");
  },

  async deleteCommission(id: number, tenantId: string) {
    return commissionRepository.delete(id, tenantId);
  },

  async bulkCreate(
    tenantId: string,
    orgId: string | null,
    rows: Array<{ groupId: number; carrier: string; amount: number; status?: string; period: string; notes?: string }>
  ) {
    const inserts = rows.map((r) => ({
      groupId: r.groupId,
      carrier: r.carrier,
      amount: String(r.amount),
      status: r.status || "pending",
      period: r.period,
      notes: r.notes ?? null,
      brokerUserId: tenantId,
      orgId: orgId ?? null,
    }));
    const created = await commissionRepository.createBulk(inserts as any);
    return { imported: created.length };
  },
};
