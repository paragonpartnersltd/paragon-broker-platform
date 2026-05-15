import { db, commissionsTable, groupsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

type CommissionRow = typeof commissionsTable.$inferSelect;
type CommissionInsert = typeof commissionsTable.$inferInsert;

export const commissionRepository = {
  findAll(tenantId: string) {
    return db
      .select({ commission: commissionsTable, group: groupsTable })
      .from(commissionsTable)
      .leftJoin(groupsTable, eq(commissionsTable.groupId, groupsTable.id))
      .where(eq(commissionsTable.brokerUserId, tenantId))
      .orderBy(commissionsTable.createdAt);
  },

  findAllRaw(tenantId: string): Promise<CommissionRow[]> {
    return db.select().from(commissionsTable).where(eq(commissionsTable.brokerUserId, tenantId));
  },

  findById(id: number, tenantId: string): Promise<CommissionRow | undefined> {
    return db
      .select()
      .from(commissionsTable)
      .where(and(eq(commissionsTable.id, id), eq(commissionsTable.brokerUserId, tenantId)))
      .then((rows) => rows[0]);
  },

  create(data: Omit<CommissionInsert, "id" | "createdAt" | "updatedAt">): Promise<CommissionRow> {
    return db.insert(commissionsTable).values(data).returning().then((rows) => rows[0]);
  },

  createBulk(rows: Omit<CommissionInsert, "id" | "createdAt" | "updatedAt">[]): Promise<CommissionRow[]> {
    if (!rows.length) return Promise.resolve([]);
    return db.insert(commissionsTable).values(rows as any).returning();
  },

  update(id: number, tenantId: string, data: Partial<CommissionInsert>): Promise<CommissionRow | undefined> {
    return db
      .update(commissionsTable)
      .set(data)
      .where(and(eq(commissionsTable.id, id), eq(commissionsTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },

  delete(id: number, tenantId: string): Promise<CommissionRow | undefined> {
    return db
      .delete(commissionsTable)
      .where(and(eq(commissionsTable.id, id), eq(commissionsTable.brokerUserId, tenantId)))
      .returning()
      .then((rows) => rows[0]);
  },
};
