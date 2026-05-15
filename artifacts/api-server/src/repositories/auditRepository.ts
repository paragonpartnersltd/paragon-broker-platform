import { db, auditsTable, groupsTable } from "@workspace/db";
import { eq, and, or, isNull, sql } from "drizzle-orm";

type AuditRow = typeof auditsTable.$inferSelect;
type AuditInsert = typeof auditsTable.$inferInsert;

export const auditRepository = {
  findAll(tenantId: string) {
    return db
      .select({ audit: auditsTable, group: groupsTable })
      .from(auditsTable)
      .leftJoin(groupsTable, eq(auditsTable.groupId, groupsTable.id))
      .where(eq(auditsTable.brokerUserId, tenantId))
      .orderBy(auditsTable.createdAt);
  },

  findAllRaw(tenantId: string): Promise<AuditRow[]> {
    return db.select().from(auditsTable).where(eq(auditsTable.brokerUserId, tenantId));
  },

  findChildren(parentId: number, tenantId: string) {
    return db
      .select({ audit: auditsTable, group: groupsTable })
      .from(auditsTable)
      .leftJoin(groupsTable, eq(auditsTable.groupId, groupsTable.id))
      .where(and(eq(auditsTable.parentAuditId, parentId), eq(auditsTable.brokerUserId, tenantId)))
      .orderBy(auditsTable.createdAt);
  },

  findById(id: number, tenantId: string) {
    return db
      .select({ audit: auditsTable, group: groupsTable })
      .from(auditsTable)
      .leftJoin(groupsTable, eq(auditsTable.groupId, groupsTable.id))
      .where(and(eq(auditsTable.id, id), eq(auditsTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
  },

  findRecent(tenantId: string, limit: number) {
    // Only top-level audits (packages or standalone) in the recent feed
    return db
      .select({ audit: auditsTable, group: groupsTable })
      .from(auditsTable)
      .leftJoin(groupsTable, eq(auditsTable.groupId, groupsTable.id))
      .where(and(eq(auditsTable.brokerUserId, tenantId), isNull(auditsTable.parentAuditId)))
      .orderBy(auditsTable.createdAt)
      .limit(limit);
  },

  create(data: Omit<AuditInsert, "id" | "createdAt" | "updatedAt">): Promise<AuditRow> {
    return db.insert(auditsTable).values(data).returning().then((rows) => rows[0]);
  },

  update(id: number, tenantId: string, data: Partial<AuditInsert>): Promise<AuditRow | undefined> {
    return db
      .update(auditsTable)
      .set(data)
      .where(and(eq(auditsTable.id, id), eq(auditsTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  updateById(id: number, data: Partial<AuditInsert>): Promise<AuditRow | undefined> {
    return db
      .update(auditsTable)
      .set(data)
      .where(eq(auditsTable.id, id))
      .returning()
      .then((rows) => rows[0]);
  },

  async rollupParent(parentId: number, tenantId: string): Promise<void> {
    // Verify parent belongs to caller before any aggregation/update
    const parent = await db
      .select()
      .from(auditsTable)
      .where(and(eq(auditsTable.id, parentId), eq(auditsTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
    if (!parent) return;

    const rows = await db
      .select({
        count: sql<number>`coalesce(sum(${auditsTable.findingsCount}), 0)::int`,
        total: sql<string>`coalesce(sum(${auditsTable.overbillingAmount}), 0)`,
      })
      .from(auditsTable)
      .where(
        and(
          eq(auditsTable.parentAuditId, parentId),
          eq(auditsTable.brokerUserId, tenantId),
        ),
      );
    const agg = rows[0];
    if (!agg) return;
    await db
      .update(auditsTable)
      .set({ findingsCount: agg.count, overbillingAmount: agg.total })
      .where(and(eq(auditsTable.id, parentId), eq(auditsTable.brokerUserId, tenantId)));
  },

  delete(id: number, tenantId: string): Promise<AuditRow | undefined> {
    return db
      .delete(auditsTable)
      .where(
        and(
          eq(auditsTable.brokerUserId, tenantId),
          or(eq(auditsTable.id, id), eq(auditsTable.parentAuditId, id)),
        ),
      )
      .returning()
      .then((rows) => rows.find((r) => r.id === id));
  },
};
