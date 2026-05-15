import { findingRepository } from "../repositories/findingRepository";
import { auditRepository } from "../repositories/auditRepository";
import { findingsTable } from "@workspace/db";

type FindingRow = typeof findingsTable.$inferSelect;

function serialize(f: FindingRow) {
  return {
    id: f.id,
    auditId: f.auditId,
    memberName: f.memberName,
    issueType: f.issueType,
    severity: f.severity,
    description: f.description,
    amount: f.amount != null ? parseFloat(f.amount) : null,
    createdAt: f.createdAt.toISOString(),
  };
}

async function recalculateAuditStats(auditId: number, tenantId: string) {
  const allFindings = await findingRepository.findAllByAudit(auditId);
  const totalOverbilling = allFindings.reduce((s, f) => s + parseFloat(f.amount ?? "0"), 0);
  const status = allFindings.length > 0 ? "flagged" : "complete";
  const updated = await auditRepository.updateById(auditId, {
    findingsCount: allFindings.length,
    overbillingAmount: String(totalOverbilling),
    status,
  } as any);
  // Propagate rollup to parent package if applicable
  if (updated?.parentAuditId) {
    await auditRepository.rollupParent(updated.parentAuditId, tenantId);
  }
  return allFindings;
}

export const findingService = {
  async listFindings(auditId: number, userId: string) {
    const audit = await auditRepository.findById(auditId, userId);
    if (!audit) return null;
    const findings = await findingRepository.findAllByAudit(auditId);
    return findings.map(serialize);
  },

  async createFinding(
    auditId: number,
    userId: string,
    data: { memberName: string; issueType: string; severity: string; description: string; amount?: number | null }
  ) {
    const auditRow = await auditRepository.findById(auditId, userId);
    if (!auditRow) return null;

    const finding = await findingRepository.create({
      ...data,
      auditId,
      amount: data.amount != null ? String(data.amount) : null,
    } as any);

    await recalculateAuditStats(auditId, userId);
    return serialize(finding);
  },

  async deleteFinding(auditId: number, id: number, userId: string) {
    const auditRow = await auditRepository.findById(auditId, userId);
    if (!auditRow) return "audit_not_found";

    const finding = await findingRepository.delete(id, auditId);
    if (!finding) return "finding_not_found";

    await recalculateAuditStats(auditId, userId);
    return "deleted";
  },

  recalculateAuditStats,
};
