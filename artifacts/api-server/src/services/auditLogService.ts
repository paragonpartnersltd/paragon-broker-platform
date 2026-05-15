import { auditLogRepository } from "../repositories/auditLogRepository";
import { Request } from "express";

export interface AuditLogEntry {
  tenantId: string;
  orgId?: string | null;
  userId: string;
  action: string;
  resourceType?: string;
  resourceId?: string | number;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

export const auditLogService = {
  async log(entry: AuditLogEntry) {
    try {
      await auditLogRepository.create({
        tenantId: entry.tenantId,
        orgId: entry.orgId ?? null,
        userId: entry.userId,
        action: entry.action,
        resourceType: entry.resourceType ?? null,
        resourceId: entry.resourceId !== undefined ? String(entry.resourceId) : null,
        metadata: entry.metadata ?? null,
        ipAddress: entry.ipAddress ?? null,
      });
    } catch {
    }
  },

  getIp(req: Request): string {
    return (
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.socket.remoteAddress ||
      "unknown"
    );
  },

  async listForTenant(tenantId: string, limit = 100) {
    const rows = await auditLogRepository.findByTenant(tenantId, limit);
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    }));
  },
};
