import { auditRepository } from "../repositories/auditRepository";
import { groupRepository } from "../repositories/groupRepository";
import { auditsTable } from "@workspace/db";

type AuditRow = typeof auditsTable.$inferSelect;

type LineInput = { lineOfCoverage: string; carrier: string };

function serialize(
  audit: AuditRow,
  groupName: string,
  groupCarrier: string,
  lineAudits: Array<ReturnType<typeof serialize>> = [],
) {
  const isPackage = audit.parentAuditId == null && audit.lineOfCoverage == null;
  return {
    id: audit.id,
    groupId: audit.groupId,
    groupName,
    carrier: audit.carrier ?? groupCarrier,
    parentAuditId: audit.parentAuditId ?? null,
    lineOfCoverage: audit.lineOfCoverage ?? null,
    isPackage,
    lineAudits,
    period: audit.period,
    type: audit.type,
    status: audit.status,
    findingsCount: audit.findingsCount,
    overbillingAmount: parseFloat(audit.overbillingAmount ?? "0"),
    notes: audit.notes ?? null,
    brokerUserId: audit.brokerUserId,
    createdAt: audit.createdAt.toISOString(),
    updatedAt: audit.updatedAt.toISOString(),
  };
}

export const auditService = {
  async listAudits(tenantId: string) {
    const rows = await auditRepository.findAll(tenantId);
    const serialized = rows.map((r) =>
      serialize(r.audit, r.group?.name ?? "Unknown", r.group?.carrier ?? ""),
    );

    // Nest line-children under their parents; return only top-level items
    const byParent = new Map<number, typeof serialized>();
    for (const a of serialized) {
      if (a.parentAuditId != null) {
        const arr = byParent.get(a.parentAuditId) ?? [];
        arr.push(a);
        byParent.set(a.parentAuditId, arr);
      }
    }

    return serialized
      .filter((a) => a.parentAuditId == null)
      .map((a) => ({ ...a, lineAudits: byParent.get(a.id) ?? [] }));
  },

  async getAudit(id: number, tenantId: string) {
    const row = await auditRepository.findById(id, tenantId);
    if (!row) return null;

    const isPackage = row.audit.parentAuditId == null && row.audit.lineOfCoverage == null;
    let lineAudits: Array<ReturnType<typeof serialize>> = [];
    if (isPackage) {
      const children = await auditRepository.findChildren(id, tenantId);
      lineAudits = children.map((c) =>
        serialize(c.audit, c.group?.name ?? "Unknown", c.group?.carrier ?? ""),
      );
    }

    return serialize(
      row.audit,
      row.group?.name ?? "Unknown",
      row.group?.carrier ?? "",
      lineAudits,
    );
  },

  async getRecentAudits(tenantId: string, limit: number) {
    const rows = await auditRepository.findRecent(tenantId, limit);
    return rows.map((r) => ({
      id: r.audit.id,
      groupName: r.group?.name ?? "Unknown",
      carrier: r.audit.carrier ?? r.group?.carrier ?? "Unknown",
      period: r.audit.period,
      status: r.audit.status,
      findingsCount: r.audit.findingsCount,
      overbillingAmount: parseFloat(r.audit.overbillingAmount ?? "0"),
      createdAt: r.audit.createdAt.toISOString(),
    }));
  },

  async getDashboardSummary(tenantId: string) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [allAudits, groups] = await Promise.all([
      auditRepository.findAllRaw(tenantId),
      groupRepository.findAll(tenantId),
    ]);

    // Only count top-level audits to avoid double-counting with package rollups
    const topLevel = allAudits.filter((a) => a.parentAuditId == null);
    const thisMonthAudits = topLevel.filter((a) => a.createdAt >= startOfMonth);
    const lastMonthAudits = topLevel.filter(
      (a) => a.createdAt >= startOfLastMonth && a.createdAt < startOfMonth,
    );

    const overbillingThisMonth = thisMonthAudits.reduce(
      (sum, a) => sum + parseFloat(a.overbillingAmount ?? "0"),
      0,
    );
    const overbillingLastMonth = lastMonthAudits.reduce(
      (sum, a) => sum + parseFloat(a.overbillingAmount ?? "0"),
      0,
    );

    const thisMonthGroups = groups.filter((g) => g.createdAt >= startOfMonth).length;
    const lastMonthGroups = groups.filter(
      (g) => g.createdAt >= startOfLastMonth && g.createdAt < startOfMonth,
    ).length;

    return {
      auditsThisMonth: thisMonthAudits.length,
      overbillingRecovered: overbillingThisMonth,
      activeGroups: groups.length,
      pendingCommissions: 0,
      auditsLastMonth: lastMonthAudits.length,
      overbillingLastMonth,
      groupsLastMonth: lastMonthGroups,
    };
  },

  async createAudit(
    tenantId: string,
    orgId: string | null,
    data: {
      groupId: number;
      period: string;
      type?: string;
      status?: string;
      parentAuditId?: number | null;
      lineOfCoverage?: string | null;
      carrier?: string | null;
      lines?: LineInput[];
    },
  ) {
    // Tenant-scoped group lookup — never allow referencing other tenants' groups
    const group = await groupRepository.findById(data.groupId, tenantId);
    if (!group) return null;

    // If attaching to a parent package, validate ownership + semantics
    if (data.parentAuditId != null) {
      const parentRow = await auditRepository.findById(data.parentAuditId, tenantId);
      if (!parentRow) return null;
      const isParentPackage =
        parentRow.audit.parentAuditId == null && parentRow.audit.lineOfCoverage == null;
      if (!isParentPackage) return null;
      // Child audits must carry both line + carrier
      if (!data.lineOfCoverage || !data.carrier) return null;
      // Parent and child must belong to the same group
      if (parentRow.audit.groupId !== data.groupId) return null;
    }

    // Case 1: bundle create — package + N children in one call
    if (data.lines && data.lines.length > 0) {
      // Package creation paths must not also specify parentAuditId
      if (data.parentAuditId != null) return null;
      const pkg = await auditRepository.create({
        groupId: data.groupId,
        period: data.period,
        type: data.type ?? "membership",
        status: data.status ?? "pending",
        parentAuditId: null,
        lineOfCoverage: null,
        carrier: null,
        brokerUserId: tenantId,
        orgId,
      } as any);

      for (const line of data.lines) {
        await auditRepository.create({
          groupId: data.groupId,
          period: data.period,
          type: data.type ?? "membership",
          status: "pending",
          parentAuditId: pkg.id,
          lineOfCoverage: line.lineOfCoverage,
          carrier: line.carrier,
          brokerUserId: tenantId,
          orgId,
        } as any);
      }

      const children = await auditRepository.findChildren(pkg.id, tenantId);
      const lineAudits = children.map((c) =>
        serialize(c.audit, group.name, group.carrier),
      );
      return serialize(pkg, group.name, group.carrier, lineAudits);
    }

    // Case 2: single audit (standalone, line-child under parent, or legacy)
    const audit = await auditRepository.create({
      groupId: data.groupId,
      period: data.period,
      type: data.type ?? "membership",
      status: data.status ?? "pending",
      parentAuditId: data.parentAuditId ?? null,
      lineOfCoverage: data.lineOfCoverage ?? null,
      carrier: data.carrier ?? null,
      brokerUserId: tenantId,
      orgId,
    } as any);

    // Bump parent rollup if this is a child (tenant-scoped)
    if (data.parentAuditId) {
      await auditRepository.rollupParent(data.parentAuditId, tenantId);
    }

    return serialize(audit, group.name, group.carrier);
  },

  async updateAudit(
    id: number,
    tenantId: string,
    patch: { status?: string; notes?: string; overbillingAmount?: number },
  ) {
    const updateData: Record<string, unknown> = {};
    if (patch.status !== undefined) updateData["status"] = patch.status;
    if (patch.notes !== undefined) updateData["notes"] = patch.notes;
    if (patch.overbillingAmount !== undefined)
      updateData["overbillingAmount"] = String(patch.overbillingAmount);

    const audit = await auditRepository.update(id, tenantId, updateData as any);
    if (!audit) return null;
    const group = await groupRepository.findById(audit.groupId, tenantId);

    if (audit.parentAuditId) {
      await auditRepository.rollupParent(audit.parentAuditId, tenantId);
    }

    return serialize(audit, group?.name ?? "Unknown", group?.carrier ?? "");
  },

  async deleteAudit(id: number, tenantId: string) {
    const existing = await auditRepository.findById(id, tenantId);
    const parentId = existing?.audit.parentAuditId ?? null;
    const deleted = await auditRepository.delete(id, tenantId);
    if (parentId) {
      await auditRepository.rollupParent(parentId, tenantId);
    }
    return deleted;
  },
};
