import { db, auditLogsTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";

type AuditLogInsert = typeof auditLogsTable.$inferInsert;

export const auditLogRepository = {
  create(data: Omit<AuditLogInsert, "id" | "createdAt">) {
    return db.insert(auditLogsTable).values(data).returning().then((r) => r[0]);
  },

  findByTenant(tenantId: string, limit = 100) {
    return db
      .select()
      .from(auditLogsTable)
      .where(eq(auditLogsTable.tenantId, tenantId))
      .orderBy(desc(auditLogsTable.createdAt))
      .limit(limit);
  },
};
